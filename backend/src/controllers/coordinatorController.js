'use strict';

const coordinatorService = require('../services/coordinatorService');
const { successResponse, errorResponse } = require('../utils/response');
const { ROLES } = require('../constants/roles');

const coordinatorController = {
  /**
   * GET /api/v1/coordinator/categories
   * - Coordinator: returns own category assignment
   * - Admin: returns all category assignments with coordinator details
   */
  async getCategories(req, res, next) {
    try {
      let data;
      if (req.user.role === ROLES.ADMIN) {
        data = await coordinatorService.getAllAssignments(req.user);
      } else {
        data = coordinatorService.getMyAssignedCategories
          ? await coordinatorService.getMyAssignedCategories(req.user.user_id)
          : [];
      }
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/coordinator/eligible-users
   * - Admin only: lists eligible active registered users for assignment
   */
  async getEligibleUsers(req, res, next) {
    try {
      const data = await coordinatorService.getEligibleUsers(req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/coordinator/categories
   * Body: { coordinator_id, category_id }
   */
  async assignCategory(req, res, next) {
    try {
      const { coordinator_id, category_id } = req.body;
      if (!coordinator_id || !category_id) {
        return errorResponse(res, 'coordinator_id and category_id are required.', 400);
      }
      const data = await coordinatorService.assignCategory(
        Number(coordinator_id),
        category_id,
        req.user.user_id,
        req.user
      );
      successResponse(res, data, 'Category coordinator assigned successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/v1/coordinator/categories/:categoryId
   */
  async removeAssignment(req, res, next) {
    try {
      const { categoryId } = req.params;
      if (!categoryId) {
        return errorResponse(res, 'categoryId is required.', 400);
      }
      await coordinatorService.removeAssignment(categoryId, req.user);
      successResponse(res, { removed: true, category_id: categoryId });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = coordinatorController;
