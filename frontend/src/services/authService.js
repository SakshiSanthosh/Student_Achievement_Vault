import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { supabase } from './supabaseClient';
import { apiClient, setAuthToken, clearAuthToken } from './apiClient';

export const authService = {
  getCurrentUser: () => {
    return getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
  },

  /**
   * Authenticate with official Supabase Auth and fetch verified institutional profile
   */
  login: async (email, password) => {
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Please enter both email address and password.');
    }

    // 1. Authenticate with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (authError || !authData?.session) {
      const msg = authError?.message || 'Invalid email or password.';
      const isUnconfirmed =
        authError?.code === 'email_not_confirmed' ||
        /email not confirmed|not verified|confirm your email/i.test(msg);
      if (isUnconfirmed) {
        const err = new Error(
          'Your institutional email is not verified yet. Check your inbox/spam folder or resend the confirmation email.'
        );
        err.code = 'EMAIL_NOT_CONFIRMED';
        throw err;
      }
      throw new Error(msg);
    }

    // 2. Persist Supabase access token in apiClient
    setAuthToken(authData.session.access_token);

    // 3. Fetch institutional user profile (verified server-side)
    let profile = null;
    try {
      profile = await apiClient.get('/auth/profile');
    } catch (apiErr) {
      // Direct Supabase database lookup fallback if backend API is not yet reached
      const { data: dbUser, error: dbErr } = await supabase
        .from('users')
        .select('*')
        .or(`auth_id.eq.${authData.user.id},email.eq.${normalizedEmail}`)
        .single();

      if (dbErr || !dbUser) {
        throw new Error('No institutional profile found for this user.');
      }
      profile = dbUser;
    }

    if (!profile) {
      throw new Error('Unable to retrieve user profile.');
    }

    if (profile.is_active === false) {
      await supabase.auth.signOut().catch(() => {});
      clearAuthToken();
      saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
      throw new Error('Your account has been deactivated. Please contact SMVITM Admin.');
    }

    const normalizedUser = {
      ...profile,
      role: profile.role ? profile.role.toUpperCase() : 'STUDENT',
    };

    saveToStorage(STORAGE_KEYS.CURRENT_USER, normalizedUser);
    return normalizedUser;
  },

  /**
   * Student account claiming and registration
   */
  register: async (studentData) => {
    // 1. Mandatory profile photo validation
    if (!studentData.photo_url) {
      throw new Error('MANDATORY: A profile photo must be uploaded before submitting registration.');
    }

    const normalizedUsn = (studentData.usn || '').trim().toUpperCase();
    const normalizedEmail = (studentData.email || '').trim().toLowerCase();

    // 2. Strict SMVITM USN validation (supports AI, AD, EC, CS and all SMVITM B.E. branches)
    const usnPattern = /^4MW\d{2}[A-Z]{2}\d{3}$/i;
    if (!usnPattern.test(normalizedUsn)) {
      throw new Error('Valid SMVITM USN is required (e.g., 4MW24AD055, 4MW23AI006, 4MW24EC054, 4MW24CS091).');
    }

    // 3. Dispatch to backend registration & claiming endpoint
    const payload = {
      name: (studentData.fullName || studentData.name || '').trim(),
      email: normalizedEmail,
      password: studentData.password,
      usn: normalizedUsn,
      year_of_study: Number(studentData.yearOfStudy || studentData.year_of_study) || 1,
      dept_id: studentData.dept_id || 1,
      photo_url: studentData.photo_url,
      department: studentData.department || 'Artificial Intelligence and Data Science',
    };

    const result = await apiClient.post('/auth/register', payload);

    // 4. Extract token if returned by backend
    let activeToken = result?.token || result?.session?.access_token || null;
    if (activeToken) {
      setAuthToken(activeToken);
    }

    // 5. Establish Supabase client session if not pending email confirmation
    if (!result?.requiresEmailVerification) {
      try {
        const { data: signInData } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: studentData.password,
        });
        if (signInData?.session?.access_token) {
          activeToken = signInData.session.access_token;
          setAuthToken(activeToken);
        }
      } catch (e) {
        // Session may already be active or email confirmation pending
      }
    }

    const claimedUser = result?.user || result;
    const requiresEmailVerification = Boolean(result?.requiresEmailVerification && !activeToken);
    const normalizedUser = {
      ...claimedUser,
      role: claimedUser?.role ? claimedUser.role.toUpperCase() : 'STUDENT',
      requiresEmailVerification,
      verificationMessage: requiresEmailVerification
        ? 'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.'
        : null,
    };

    if (!normalizedUser.requiresEmailVerification) {
      saveToStorage(STORAGE_KEYS.CURRENT_USER, normalizedUser);
    }
    return normalizedUser;
  },

  /**
   * Resend institutional email confirmation link via backend
   */
  resendConfirmation: async (email) => {
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error('Please enter your registered institutional email address.');
    }
    return await apiClient.post('/auth/resend-confirmation', { email: normalizedEmail });
  },

  /**
   * Sign out of Supabase Auth and clear local session state
   */
  logout: async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      // Ignore network errors during sign out
    }
    clearAuthToken();
    saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
  },

  /**
   * Session restoration from Supabase Auth on page refresh
   */
  restoreSession: async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) {
        clearAuthToken();
        saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
        return null;
      }

      setAuthToken(session.access_token);

      let profile = null;
      try {
        profile = await apiClient.get('/auth/profile');
      } catch (apiErr) {
        const { data: dbUser } = await supabase
          .from('users')
          .select('*')
          .or(`auth_id.eq.${session.user.id},email.eq.${session.user.email}`)
          .single();
        if (dbUser) profile = dbUser;
      }

      if (profile) {
        const normalizedUser = {
          ...profile,
          role: profile.role ? profile.role.toUpperCase() : 'STUDENT',
        };
        saveToStorage(STORAGE_KEYS.CURRENT_USER, normalizedUser);
        return normalizedUser;
      }

      return getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    } catch (err) {
      return getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    }
  },

  /**
   * Authenticated password change
   */
  changePassword: async (userId, oldPassword, newPassword) => {
    return await apiClient.post('/auth/change-password', {
      old_password: oldPassword,
      new_password: newPassword,
    });
  },

  /**
   * Send password reset email via Supabase Auth
   */
  requestPasswordReset: async (email) => {
    const normalizedEmail = (email || '').trim().toLowerCase();
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        return await apiClient.post('/auth/forgot-password', { email: normalizedEmail });
      }
      return { success: true, message: 'Password reset instructions sent to your institutional email.' };
    } catch (err) {
      return await apiClient.post('/auth/forgot-password', { email: normalizedEmail });
    }
  },

  /**
   * Complete password reset
   */
  resetPasswordWithToken: async (emailOrPassword, newPassword) => {
    const password = newPassword || emailOrPassword;
    const { error } = await supabase.auth.updateUser({
      password,
    });
    if (error) {
      throw new Error(error.message || 'Failed to update password.');
    }
    return { success: true, message: 'Password successfully reset. You may now log in.' };
  },
};
