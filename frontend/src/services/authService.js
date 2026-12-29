import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { supabase } from './supabaseClient';
import { apiClient, setAuthToken, clearAuthToken } from './apiClient';
import {
  isSessionExpired,
  isValidInstitutionalEmail,
  REGISTRATION_SUCCESS_MESSAGE,
  sanitizeDemoUserDisplay,
  sanitizeImageUrl,
} from '../utils/authSessionHelpers';

let authTransitionCount = 0;

export const authService = {
  isAuthTransitionInProgress: () => authTransitionCount > 0,

  getCurrentUser: () => {
    const cached = getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    return sanitizeDemoUserDisplay(cached);
  },

  /**
   * Clears only broken/stale local auth tokens without affecting server state unnecessarily.
   */
  clearStaleSession: async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      // Ignore client storage cleanup errors
    }
    clearAuthToken();
    saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
  },

  /**
   * Ensures expired or orphaned local tokens are cleaned while leaving valid sessions untouched.
   */
  clearInvalidLocalAuthStateIfNeeded: async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) {
        await authService.clearStaleSession();
        return null;
      }
      if (!session?.access_token) {
        clearAuthToken();
        saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
        return null;
      }
      if (isSessionExpired(session)) {
        const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshData?.session?.access_token) {
          await authService.clearStaleSession();
          return null;
        }
        setAuthToken(refreshData.session.access_token);
        return refreshData.session;
      }
      setAuthToken(session.access_token);
      return session;
    } catch (err) {
      clearAuthToken();
      saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
      return null;
    }
  },

  /**
   * Authenticate with official Supabase Auth and fetch verified institutional profile
   */
  login: async (email, password) => {
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Please enter both email address and password.');
    }

    authTransitionCount += 1;
    try {
      // Purge any stale/expired local token state before attempting fresh login
      await authService.clearInvalidLocalAuthStateIfNeeded();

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
            'Your institutional email is not verified yet. Please check your inbox and spam folder, or click Resend Verification Email below.'
          );
          err.code = 'EMAIL_NOT_CONFIRMED';
          throw err;
        }
        if (/invalid login credentials/i.test(msg)) {
          throw new Error('Invalid email or password.');
        }
        throw new Error(msg);
      }

      // 2. Persist Supabase access token in apiClient
      let accessToken = authData.session.access_token;
      setAuthToken(accessToken);

      // 3. Fetch institutional user profile (strictly verified server-side; pass fresh token explicitly)
      let profile = null;
      try {
        profile = await apiClient.get('/auth/profile', {
          headers: { Authorization: `Bearer ${accessToken}` },
          skipAuthClear: true,
        });
      } catch (apiErr) {
        if (apiErr?.status === 401) {
          const { data: refreshData } = await supabase.auth.refreshSession().catch(() => ({ data: {} }));
          if (refreshData?.session?.access_token) {
            accessToken = refreshData.session.access_token;
            setAuthToken(accessToken);
            profile = await apiClient.get('/auth/profile', {
              headers: { Authorization: `Bearer ${accessToken}` },
              skipAuthClear: true,
            }).catch((retryErr) => {
              throw retryErr;
            });
          } else {
            await authService.clearStaleSession();
            throw new Error('Unable to establish an active session. Please try signing in again.');
          }
        } else {
          await authService.clearStaleSession();
          const err = new Error(apiErr?.message || 'Unable to verify institutional profile.');
          err.status = apiErr?.status;
          err.code = apiErr?.code;
          throw err;
        }
      }

      if (!profile) {
        await authService.clearStaleSession();
        throw new Error('Unable to retrieve user profile.');
      }

      if (profile.is_active === false) {
        await authService.clearStaleSession();
        throw new Error('Your account has been deactivated. Please contact SMVITM Admin.');
      }

      if ((profile.role || '').toUpperCase() === 'FACULTY') {
        await authService.clearStaleSession();
        throw new Error('Access denied: Faculty accounts do not have application access.');
      }

      const resolvedDepartment = profile.department || profile.dept_name || null;
      const normalizedUser = sanitizeDemoUserDisplay({
        ...profile,
        role: profile.role ? profile.role.toUpperCase() : 'STUDENT',
        department: resolvedDepartment,
        dept_name: profile.dept_name || resolvedDepartment,
        photo_url: sanitizeImageUrl(profile.photo_url),
      });

      saveToStorage(STORAGE_KEYS.CURRENT_USER, normalizedUser);
      return normalizedUser;
    } finally {
      authTransitionCount = Math.max(0, authTransitionCount - 1);
    }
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
      verificationMessage: requiresEmailVerification ? REGISTRATION_SUCCESS_MESSAGE : null,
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
    if (!isValidInstitutionalEmail(normalizedEmail)) {
      throw new Error('Please enter a valid registered institutional email address.');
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
      const activeSession = await authService.clearInvalidLocalAuthStateIfNeeded();
      if (!activeSession?.access_token) {
        return null;
      }

      setAuthToken(activeSession.access_token);

      let profile = null;
      try {
        profile = await apiClient.get('/auth/profile', {
          headers: { Authorization: `Bearer ${activeSession.access_token}` },
          skipAuthClear: true,
        });
      } catch (apiErr) {
        if (apiErr?.status === 401) {
          const { data: refreshData } = await supabase.auth.refreshSession().catch(() => ({ data: {} }));
          if (refreshData?.session?.access_token) {
            try {
              setAuthToken(refreshData.session.access_token);
              profile = await apiClient.get('/auth/profile', {
                headers: { Authorization: `Bearer ${refreshData.session.access_token}` },
                skipAuthClear: true,
              });
            } catch (retryErr) {
              if (retryErr?.status === 401 || retryErr?.status === 403) {
                await authService.clearStaleSession();
              }
              return null;
            }
          } else {
            await authService.clearStaleSession();
            return null;
          }
        } else if (apiErr?.status === 403) {
          await authService.clearStaleSession();
          return null;
        } else {
          // Do not clear a valid session on transient network/5xx outage
          return authService.getCurrentUser();
        }
      }

      if (!profile || profile.is_active === false || (profile.role || '').toUpperCase() === 'FACULTY') {
        await authService.clearStaleSession();
        return null;
      }

      const resolvedDepartment = profile.department || profile.dept_name || null;
      const normalizedUser = sanitizeDemoUserDisplay({
        ...profile,
        role: profile.role ? profile.role.toUpperCase() : 'STUDENT',
        department: resolvedDepartment,
        dept_name: profile.dept_name || resolvedDepartment,
        photo_url: sanitizeImageUrl(profile.photo_url),
      });
      saveToStorage(STORAGE_KEYS.CURRENT_USER, normalizedUser);
      return normalizedUser;
    } catch (err) {
      return null;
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
