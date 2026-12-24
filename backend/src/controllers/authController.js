const authService = require('../services/authService');
const { validateLogin, validateRegister } = require('../validators/authValidator');
const { successResponse, errorResponse } = require('../utils/response');

const authController = {
  async login(req, res, next) {
    try {
      const validationErrors = validateLogin(req.body);
      if (validationErrors.length > 0) {
        return errorResponse(res, validationErrors.join(' '), 400);
      }

      const result = await authService.login(req.body.email, req.body.password);
      return successResponse(res, result, 'Login successful.');
    } catch (err) {
      next(err);
    }
  },

  async register(req, res, next) {
    try {
      const sanitizedBody = {
        name: req.body.name,
        email: req.body.email,
        password: req.body.password,
        usn: req.body.usn,
        dept_id: req.body.dept_id,
        year_of_study: req.body.year_of_study,
        photo_url: req.body.photo_url,
        photo_file_id: req.body.photo_file_id,
      };
      const validationErrors = validateRegister(sanitizedBody);
      if (validationErrors.length > 0) {
        return errorResponse(res, validationErrors.join(' '), 400);
      }

      const result = await authService.register(sanitizedBody);
      let message;
      if (result.requiresEmailVerification) {
        message = 'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.';
      } else {
        message = result.is_claimed
          ? 'Student account successfully linked to institutional record.'
          : 'Student registration successful.';
      }
      return successResponse(res, result, message, 201);
    } catch (err) {
      next(err);
    }
  },

  async resendConfirmation(req, res, next) {
    try {
      const { email } = req.body;
      if (!email || !email.trim()) {
        return errorResponse(res, 'Institutional email is required.', 400);
      }
      const result = await authService.resendConfirmation(email);
      return successResponse(res, result, result.message);
    } catch (err) {
      next(err);
    }
  },

  async getProfile(req, res, next) {
    try {
      const profile = await authService.getCurrentUserProfile(req.user.user_id);
      return successResponse(res, profile, 'Profile fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async claimAccount(req, res, next) {
    try {
      const { usn } = req.body;
      if (!usn) return errorResponse(res, 'Institutional USN is required to claim account.', 400);

      const result = await authService.claimAccount(req.user.email, usn, req.user.auth_id);
      return successResponse(res, result, 'Account linked successfully.');
    } catch (err) {
      next(err);
    }
  },

  async logout(req, res) {
    // In stateless JWT / Supabase Auth, client clears its local session token
    return successResponse(res, null, 'Logged out successfully.');
  },

  /**
   * POST /api/v1/auth/change-password
   * Body: { old_password, new_password }
   * Authenticated user changes their own password.
   */
  async changePassword(req, res, next) {
    try {
      const { old_password, new_password } = req.body;
      if (!old_password || !new_password) {
        return errorResponse(res, 'old_password and new_password are required.', 400);
      }
      const result = await authService.changePassword(
        req.user.user_id,
        old_password,
        new_password,
        req.user.email,
        req.authToken
      );
      return successResponse(res, result, 'Password changed successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/auth/forgot-password
   * Body: { email }
   * Public endpoint — sends password reset email.
   */
  async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      if (!email || !email.trim()) {
        return errorResponse(res, 'email is required.', 400);
      }
      const result = await authService.requestPasswordReset(email);
      return successResponse(res, result, result.message);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = authController;
