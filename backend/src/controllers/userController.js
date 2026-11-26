const userService = require('../services/userService');
const authService = require('../services/authService');
const { ROLES } = require('../constants/roles');
const { successResponse, errorResponse } = require('../utils/response');

const userController = {
  async getUsers(req, res, next) {
    try {
      const filters = {
        role: req.query.role,
        is_active: req.query.is_active !== undefined ? req.query.is_active === 'true' : undefined,
        dept_id: req.query.dept_id ? Number(req.query.dept_id) : undefined,
      };

      // If calling user is a Student, restrict search strictly to active Students (for team member selection)
      if (req.user && req.user.role === ROLES.STUDENT) {
        filters.role = ROLES.STUDENT;
        filters.is_active = true;
      }

      const users = await userService.getUsers(filters);
      return successResponse(res, users, 'Users retrieved successfully.');
    } catch (err) {
      next(err);
    }
  },

  async getUserById(req, res, next) {
    try {
      const user = await userService.getUserById(Number(req.params.id));
      return successResponse(res, user, 'User retrieved successfully.');
    } catch (err) {
      next(err);
    }
  },

  async createUser(req, res, next) {
    try {
      const newUser = await userService.createUser(req.body, req.user);
      return successResponse(res, newUser, 'User provisioned successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  async updateUser(req, res, next) {
    try {
      const updated = await userService.updateUser(Number(req.params.id), req.body, req.user);
      return successResponse(res, updated, 'User updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  async toggleStatus(req, res, next) {
    try {
      const updated = await userService.toggleUserStatus(Number(req.params.id), req.user);
      return successResponse(res, updated, 'User status toggled successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/v1/users/:id/reset-password
   * Body: { new_password? }  (defaults to 'Password@123')
   * Admin only — resets another user's password via Supabase Auth admin API.
   */
  async adminResetPassword(req, res, next) {
    try {
      const targetId = Number(req.params.id);
      if (!targetId || isNaN(targetId)) return errorResponse(res, 'Invalid user ID.', 400);
      const newPassword = req.body.new_password || 'Password@123';
      const result = await authService.adminResetPassword(targetId, newPassword, req.user);
      return successResponse(res, result, result.message);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = userController;
