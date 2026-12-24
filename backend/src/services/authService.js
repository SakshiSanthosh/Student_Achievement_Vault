const { supabase, supabaseAdmin } = require('../integrations/supabase/client');
const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const env = require('../config/env');
const { ROLES, normalizeRole } = require('../constants/roles');
const logger = require('../utils/logger');

const USN_PATTERN = /^4MW\d{2}[A-Z]{2}\d{3}$/i;

function getRedirectUrl() {
  const firstOrigin = String(env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim();
  const base = (firstOrigin || 'http://localhost:5173').replace(/\/+$/, '');
  return `${base}/auth/callback`;
}

async function attachResolvedPhotoUrl(user) {
  if (!user) return user;
  let resolved = null;
  if (user.photo_file_id && storageService?.resolveAccessibleUrl) {
    try {
      resolved = await storageService.resolveAccessibleUrl(user.photo_file_id, 3600);
    } catch (e) {
      logger.warn(`Failed to resolve photo URL for user ${user.user_id}:`, e.message);
    }
  }
  return {
    ...user,
    photo_url: resolved || user.photo_url || null,
  };
}

const authService = {
  async login(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    // 1. Look up user profile in public.users first
    const appUser = await db.getUserByEmail(normalizedEmail);
    if (!appUser) {
      throw Object.assign(
        new Error('No institutional account found with this email address.'),
        { statusCode: 404 }
      );
    }

    if (normalizeRole(appUser.role) === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access. Contact an Administrator if Coordinator access is required.'),
        { statusCode: 403 }
      );
    }

    if (!appUser.is_active && appUser.approval_status !== 'Pending') {
      throw Object.assign(
        new Error('Your institutional account has been deactivated. Please contact SMVITM Admin.'),
        { statusCode: 403 }
      );
    }

    // 2. Authenticate with Supabase Auth
    const authClient = (supabase?.auth ? supabase : null) || supabaseAdmin;
    if (!authClient) {
      throw Object.assign(new Error('Authentication service is currently unconfigured.'), { statusCode: 503 });
    }

    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (authError || !authData.session) {
      logger.warn(`Failed login attempt for ${normalizedEmail}`, authError);
      const rawMsg = (authError?.message || '').toLowerCase();
      if (rawMsg.includes('email not confirmed') || rawMsg.includes('not confirmed')) {
        throw Object.assign(
          new Error('Email not confirmed. Please verify your email address before signing in, or request a new verification email.'),
          { statusCode: 403, code: 'EMAIL_NOT_CONFIRMED' }
        );
      }
      throw Object.assign(
        new Error('Invalid email or password.'),
        { statusCode: 401 }
      );
    }

    // 3. Ensure auth_id is linked if missing
    if (!appUser.auth_id && authData.user?.id) {
      logger.info(`Linking auth_id ${authData.user.id} to user_id ${appUser.user_id}`);
      await db.linkAuthId(appUser.user_id, authData.user.id);
      appUser.auth_id = authData.user.id;
    }

    const enrichedUser = await attachResolvedPhotoUrl(appUser);

    return {
      user: enrichedUser,
      token: authData.session.access_token,
      expires_at: authData.session.expires_at,
    };
  },

  async register(studentData) {
    const normalizedEmail = (studentData.email || '').trim().toLowerCase();
    const normalizedUsn = (studentData.usn || '').trim().toUpperCase();

    // 1. Format validation: 4MW + 2 digits + 2 letters + 3 digits (e.g., 4MW24AD055)
    if (!normalizedUsn || !USN_PATTERN.test(normalizedUsn)) {
      throw Object.assign(
        new Error('Invalid USN format. Must follow standard SMVITM format (e.g., 4MW24AD055).'),
        { statusCode: 400 }
      );
    }

    // 2. Look up the institutional student record by USN
    const studentRecord = db.getUserByUsn ? await db.getUserByUsn(normalizedUsn) : null;
    const existingByEmail = await db.getUserByEmail(normalizedEmail);

    const authClient = (supabase?.auth ? supabase : null) || supabaseAdmin;
    if (!authClient) {
      throw Object.assign(new Error('Authentication service is currently unconfigured.'), { statusCode: 503 });
    }

    // 3. CASE A: Completely new student (USN not yet in public.users)
    if (!studentRecord) {
      return await this._registerNewStudent(studentData, normalizedEmail, normalizedUsn, existingByEmail, authClient);
    }

    // 4. CASE B: Existing institutional student record — link auth_id cleanly without duplicating
    if (studentRecord.auth_id) {
      if (supabaseAdmin?.auth?.admin?.getUserById) {
        try {
          const { data: existingAuth } = await supabaseAdmin.auth.admin.getUserById(studentRecord.auth_id);
          if (existingAuth?.user && !existingAuth.user.email_confirmed_at) {
            throw Object.assign(
              new Error('This USN is already registered, but your institutional email is not verified yet. Please check your inbox/spam folder or resend the verification email.'),
              {
                statusCode: 409,
                code: 'EMAIL_NOT_CONFIRMED',
                email: existingAuth.user.email || studentRecord.email || normalizedEmail,
              }
            );
          }
        } catch (err) {
          if (err.code === 'EMAIL_NOT_CONFIRMED') throw err;
        }
      }
      throw Object.assign(
        new Error('This USN has already been registered. Please sign in instead.'),
        { statusCode: 409 }
      );
    }

    // 4.2. Validate eligibility before creating credentials in Auth provider
    if (!studentRecord.is_active && studentRecord.approval_status !== 'Pending') {
      throw Object.assign(
        new Error('Account claim blocked: Target student record is inactive. Please contact SMVITM administration.'),
        { statusCode: 403 }
      );
    }

    if (studentRecord.role && studentRecord.role !== ROLES.STUDENT) {
      throw Object.assign(
        new Error('Account registration is only available for student accounts.'),
        { statusCode: 403 }
      );
    }

    // 4.3. Check email consistency
    if (studentRecord.email && studentRecord.email.trim().toLowerCase() !== normalizedEmail) {
      throw Object.assign(
        new Error('USN is registered under a different institutional email address. Please contact administration.'),
        { statusCode: 400 }
      );
    }

    if (!studentRecord.email && existingByEmail && existingByEmail.user_id !== studentRecord.user_id) {
      throw Object.assign(
        new Error('An institutional account with this email address already exists.'),
        { statusCode: 409 }
      );
    }

    // 4.4. Create Supabase Auth user with confirmation redirect URL
    const { data: authData, error: authError } = await authClient.auth.signUp({
      email: normalizedEmail,
      password: studentData.password,
      options: {
        emailRedirectTo: getRedirectUrl(),
        data: {
          name: studentRecord.name || studentData.name.trim(),
          usn: normalizedUsn,
          role: ROLES.STUDENT,
        },
      },
    });

    if (authError) {
      logger.error('Supabase auth signup failed for existing student claim', authError);
      throw Object.assign(
        new Error(authError.message || 'Registration failed at authentication service.'),
        { statusCode: authError.status || 400 }
      );
    }

    if (authData.user?.identities && authData.user.identities.length === 0) {
      throw Object.assign(
        new Error('An authentication account with this email address already exists. Please sign in or resend your verification email.'),
        { statusCode: 409, code: 'ACCOUNT_EXISTS', email: normalizedEmail }
      );
    }

    const authId = authData.user?.id || null;
    if (!authId) {
      throw Object.assign(
        new Error('Authentication provider did not return a valid user identity.'),
        { statusCode: 500 }
      );
    }

    // 4.5. Upload mandatory profile photo and link newly created Auth ID to existing public.users record
    let linkedUser;
    try {
      const additionalUpdates = {};
      if (!studentRecord.email) {
        additionalUpdates.email = normalizedEmail;
      }
      if (studentData.photo_url || studentData.photo_file_id) {
        additionalUpdates.photo_file_id = await this._uploadRegistrationPhoto(studentRecord.user_id, studentData);
      }
      if (studentData.year_of_study && !studentRecord.year_of_study) {
        additionalUpdates.year_of_study = Number(studentData.year_of_study);
      }
      if (studentData.dept_id && !studentRecord.dept_id) {
        additionalUpdates.dept_id = Number(studentData.dept_id);
      }

      linkedUser = await db.linkAuthId(studentRecord.user_id, authId, additionalUpdates);
    } catch (linkError) {
      logger.error(`Failed to link auth_id ${authId} to existing student record`, linkError);
      await this._cleanupOrphanedAuthUser(authId);
      throw Object.assign(
        new Error(linkError.message || 'Failed to link account to student record. Please try again.'),
        { statusCode: linkError.statusCode || 500 }
      );
    }

    const enrichedUser = await attachResolvedPhotoUrl(linkedUser);
    const requiresEmailVerification = !authData.session;

    return {
      user: enrichedUser,
      session: authData.session || null,
      requiresEmailVerification,
      confirmationEmailSent: Boolean(authData.user?.confirmation_sent_at || authData.session),
      is_claimed: true,
    };
  },

  async _uploadRegistrationPhoto(userId, studentData) {
    if (studentData.photo_url && String(studentData.photo_url).startsWith('data:image/')) {
      try {
        const matches = String(studentData.photo_url).match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        if (matches && storageService?.uploadFile) {
          const mimeType = matches[1];
          const buffer = Buffer.from(matches[2], 'base64');
          const ext = mimeType.split('/')[1] || 'jpg';
          const storagePath = `students/profile_${userId}_${Date.now()}.${ext}`;
          await storageService.uploadFile({
            bucket: storageService.BUCKETS.PROFILE_PHOTOS,
            path: storagePath,
            buffer,
            mimeType,
            upsert: true,
          });
          return `sb:${storageService.BUCKETS.PROFILE_PHOTOS}/${storagePath}`;
        }
      } catch (uploadErr) {
        logger.warn('Failed to upload profile photo to Supabase Storage, preserving safe reference:', uploadErr);
      }
    }
    return studentData.photo_file_id || studentData.photo_url || null;
  },

  async _registerNewStudent(studentData, normalizedEmail, normalizedUsn, existingByEmail, authClient) {
    // 1. Prevent duplicate emails before calling Supabase Auth
    if (existingByEmail) {
      throw Object.assign(
        new Error('An institutional account with this email address already exists.'),
        { statusCode: 409 }
      );
    }

    // 2. Validate department & year server-side (never trust client-supplied role/status)
    const deptId = Number(studentData.dept_id);
    if (!Number.isInteger(deptId) || deptId <= 0) {
      throw Object.assign(new Error('A valid academic department is required.'), { statusCode: 400 });
    }
    if (db.getDepartments) {
      const depts = await db.getDepartments();
      if (Array.isArray(depts) && depts.length > 0 && !depts.some((d) => Number(d.dept_id) === deptId)) {
        throw Object.assign(new Error('Selected academic department does not exist.'), { statusCode: 400 });
      }
    }

    const yearOfStudy = Number(studentData.year_of_study);
    if (!Number.isInteger(yearOfStudy) || yearOfStudy < 1 || yearOfStudy > 4) {
      throw Object.assign(new Error('Year of study must be between 1 and 4.'), { statusCode: 400 });
    }

    // 3. Create Supabase Auth account (always role = Student; email verification required)
    const { data: authData, error: authError } = await authClient.auth.signUp({
      email: normalizedEmail,
      password: studentData.password,
      options: {
        emailRedirectTo: getRedirectUrl(),
        data: {
          name: studentData.name.trim(),
          usn: normalizedUsn,
          role: ROLES.STUDENT,
        },
      },
    });

    if (authError) {
      logger.error('Supabase auth signup failed for new student', authError);
      throw Object.assign(
        new Error(authError.message || 'Registration failed at authentication service.'),
        { statusCode: authError.status || 400 }
      );
    }

    if (authData.user?.identities && authData.user.identities.length === 0) {
      throw Object.assign(
        new Error('An authentication account with this email address already exists. Please sign in or resend your verification email.'),
        { statusCode: 409, code: 'ACCOUNT_EXISTS', email: normalizedEmail }
      );
    }

    const authId = authData.user?.id || null;
    if (!authId) {
      throw Object.assign(
        new Error('Authentication provider did not return a valid user identity.'),
        { statusCode: 500 }
      );
    }

    // 4. Create active institutional student record (email verification required via Supabase Auth before sign in)
    let newUser;
    try {
      const safeInitialPhoto =
        studentData.photo_file_id ||
        (studentData.photo_url && !String(studentData.photo_url).startsWith('data:image/')
          ? studentData.photo_url
          : null);

      newUser = await db.createUser({
        auth_id: authId,
        usn_or_emp_id: normalizedUsn,
        name: studentData.name.trim(),
        email: normalizedEmail,
        role: ROLES.STUDENT,
        dept_id: deptId,
        year_of_study: yearOfStudy,
        photo_file_id: safeInitialPhoto,
        is_active: true,
        approval_status: 'Approved',
        created_at: new Date().toISOString(),
      });

      if (newUser?.user_id && studentData.photo_url && String(studentData.photo_url).startsWith('data:image/')) {
        const uploadedRef = await this._uploadRegistrationPhoto(newUser.user_id, studentData);
        if (uploadedRef && db.updateUser) {
          newUser = (await db.updateUser(newUser.user_id, { photo_file_id: uploadedRef })) || newUser;
        }
      }
    } catch (createErr) {
      logger.error('Failed to insert new student record in database', createErr);
      await this._cleanupOrphanedAuthUser(authId);
      const isUniqueViolation =
        createErr?.code === '23505' || /duplicate key|already exists/i.test(createErr?.message || '');
      if (isUniqueViolation) {
        throw Object.assign(
          new Error('A student account with this USN or email already exists.'),
          { statusCode: 409 }
        );
      }
      throw Object.assign(
        new Error(createErr?.message || 'Failed to create student profile. Please try again.'),
        { statusCode: createErr?.statusCode || 500 }
      );
    }

    const enrichedUser = await attachResolvedPhotoUrl(newUser);

    return {
      user: enrichedUser,
      session: null,
      requiresEmailVerification: true,
      confirmationEmailSent: Boolean(authData.user?.confirmation_sent_at || authData.session),
      is_claimed: false,
    };
  },

  async _cleanupOrphanedAuthUser(authId) {
    if (!authId) return;
    try {
      const admin = supabaseAdmin?.auth?.admin || (supabase?.auth?.admin ? supabase.auth.admin : null);
      if (admin && admin.deleteUser) {
        await admin.deleteUser(authId);
        logger.info(`Cleaned up orphaned auth user ${authId}`);
      }
    } catch (err) {
      logger.warn(`Failed to clean up orphaned auth user ${authId}: ${err.message}`);
    }
  },

  async getCurrentUserProfile(userId) {
    const user = await db.getUserById(userId);
    if (!user) throw new Error('User profile not found.');
    return await attachResolvedPhotoUrl(user);
  },

  async resendConfirmation(email) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw Object.assign(
        new Error('Please provide a valid registered institutional email address.'),
        { statusCode: 400 }
      );
    }

    const appUser = await db.getUserByEmail(normalizedEmail);
    if (!appUser) {
      throw Object.assign(
        new Error('No registered institutional account was found with this email address.'),
        { statusCode: 404 }
      );
    }

    if (!appUser.is_active && appUser.approval_status !== 'Pending') {
      throw Object.assign(
        new Error('This institutional account has been deactivated. Please contact SMVITM Admin.'),
        { statusCode: 403 }
      );
    }

    if (normalizeRole(appUser.role) === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    }

    if (appUser.auth_id && supabaseAdmin?.auth?.admin?.getUserById) {
      try {
        const { data: authLookup } = await supabaseAdmin.auth.admin.getUserById(appUser.auth_id);
        if (authLookup?.user?.email_confirmed_at) {
          throw Object.assign(
            new Error('This email address is already verified. Please sign in with your password.'),
            { statusCode: 409 }
          );
        }
      } catch (err) {
        if (err.statusCode === 409) throw err;
      }
    }

    const authClient = (supabase?.auth ? supabase : null) || supabaseAdmin;
    if (!authClient?.auth?.resend) {
      throw Object.assign(new Error('Email verification resend service is currently unavailable.'), { statusCode: 503 });
    }

    const { error } = await authClient.auth.resend({
      type: 'signup',
      email: normalizedEmail,
      options: {
        emailRedirectTo: getRedirectUrl(),
      },
    });

    if (error) {
      logger.error(`Failed to resend confirmation email to ${normalizedEmail}:`, error);
      const isRateLimit =
        error.status === 429 ||
        error.code === 'over_email_send_rate_limit' ||
        /rate limit|only request this after/i.test(error.message || '');
      if (isRateLimit) {
        throw Object.assign(
          new Error('Please wait a minute before requesting another verification link.'),
          { statusCode: 429 }
        );
      }
      throw Object.assign(
        new Error(error.message || 'Failed to resend verification email. Please check SMTP configuration or try again shortly.'),
        { statusCode: error.status || 400 }
      );
    }

    return {
      success: true,
      email: normalizedEmail,
      message: 'A new verification link has been sent to your registered institutional email address. Please check your inbox and spam folder.',
    };
  },

  async claimAccount(email, usn, authId, additionalUpdates = {}) {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsn = usn.trim().toUpperCase();

    let candidate = await db.getUserByEmail(normalizedEmail);
    if (!candidate && db.getUserByUsn) {
      candidate = await db.getUserByUsn(normalizedUsn);
    }
    if (!candidate) {
      throw Object.assign(
        new Error('USN not found in registered student records. Please ensure your USN is correct, or contact the college administration to be added to the student roster.'),
        { statusCode: 404 }
      );
    }

    if (!candidate.is_active) {
      throw Object.assign(
        new Error('Account claim blocked: Target student record is inactive. Please contact SMVITM administration.'),
        { statusCode: 403 }
      );
    }

    if (candidate.role && candidate.role !== ROLES.STUDENT) {
      throw Object.assign(
        new Error('Account claim is only available for student records.'),
        { statusCode: 403 }
      );
    }

    if (candidate.auth_id && candidate.auth_id !== authId) {
      throw Object.assign(
        new Error('This student record has already been linked to an identity. Please log in instead.'),
        { statusCode: 409 }
      );
    }

    const candidateUsn = (candidate.usn_or_emp_id || '').trim().toUpperCase();
    if (candidateUsn && candidateUsn !== normalizedUsn) {
      throw Object.assign(
        new Error('USN does not match institutional pre-provisioned records.'),
        { statusCode: 400 }
      );
    }

    const updated = await db.linkAuthId(candidate.user_id, authId, additionalUpdates);
    return updated;
  },

  /**
   * Change password for the currently authenticated user.
   * Requires the user's current (old) password to be provided to Supabase Auth.
   */
  async changePassword(userId, oldPassword, newPassword, userEmail, userToken) {
    if (!newPassword || newPassword.length < 6) {
      throw Object.assign(new Error('New password must be at least 6 characters.'), { statusCode: 400 });
    }

    const authClient = supabaseAdmin || supabase;
    if (!authClient) {
      throw Object.assign(new Error('Authentication service is currently unconfigured.'), { statusCode: 503 });
    }

    // Re-authenticate with old password to validate it
    const user = await db.getUserById(userId);
    if (!user) throw Object.assign(new Error('User not found.'), { statusCode: 404 });

    const { error: signInError } = await authClient.auth.signInWithPassword({
      email: user.email,
      password: oldPassword,
    });

    if (signInError) {
      throw Object.assign(new Error('Current password is incorrect.'), { statusCode: 401 });
    }

    // Update the password in Supabase Auth via admin API
    if (!user.auth_id) {
      throw Object.assign(new Error('User account is not linked to an authentication identity.'), { statusCode: 400 });
    }

    const { error: updateError } = await authClient.auth.admin.updateUserById(user.auth_id, {
      password: newPassword,
    });

    if (updateError) {
      throw Object.assign(new Error(updateError.message || 'Password update failed.'), { statusCode: 500 });
    }

    logger.info(`Password changed successfully for user_id ${userId}`);
    return { success: true, message: 'Password changed successfully.' };
  },

  /**
   * Initiate a password reset email (forgot password flow).
   * Uses Supabase Auth magic link / reset email.
   */
  async requestPasswordReset(email) {
    const normalizedEmail = email.trim().toLowerCase();

    const authClient = supabaseAdmin || supabase;
    if (!authClient) {
      throw Object.assign(new Error('Authentication service is currently unconfigured.'), { statusCode: 503 });
    }

    // Check the user exists in public.users (don't reveal whether account exists for security)
    const user = await db.getUserByEmail(normalizedEmail);
    // Regardless of whether user exists, return success to prevent email enumeration
    if (!user) {
      return { success: true, message: 'If this email is registered, password reset instructions have been sent.' };
    }

    const { error } = await authClient.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: getRedirectUrl(),
    });
    if (error) {
      logger.warn(`Password reset request failed for ${normalizedEmail}:`, error);
      // Still return success to avoid revealing account existence
    }

    return { success: true, message: 'If this email is registered, password reset instructions have been sent.' };
  },

  /**
   * Admin resets a user's password to a specified default.
   * Uses Supabase Auth admin API - no old password required.
   */
  async adminResetPassword(targetUserId, newPassword = 'Password@123', actorUser) {
    if (actorUser.role !== ROLES.ADMIN) {
      throw Object.assign(new Error('Unauthorized: Only administrators can reset account passwords.'), { statusCode: 403 });
    }

    const targetUser = await db.getUserById(targetUserId);
    if (!targetUser) {
      throw Object.assign(new Error('Target user not found.'), { statusCode: 404 });
    }

    if (!targetUser.auth_id) {
      throw Object.assign(
        new Error('This user account is not yet linked to an authentication identity and cannot have their password reset.'),
        { statusCode: 400 }
      );
    }

    const authClient = supabaseAdmin || supabase;
    if (!authClient) {
      throw Object.assign(new Error('Authentication service is currently unconfigured.'), { statusCode: 503 });
    }

    const { error } = await authClient.auth.admin.updateUserById(targetUser.auth_id, {
      password: newPassword,
    });

    if (error) {
      throw Object.assign(new Error(error.message || 'Password reset failed.'), { statusCode: 500 });
    }

    logger.info(`Admin user_id ${actorUser.user_id} reset password for user_id ${targetUserId}`);
    return { success: true, message: `Password reset successfully for ${targetUser.name}.` };
  },
};

module.exports = authService;
