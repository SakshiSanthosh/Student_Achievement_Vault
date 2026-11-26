const achievementService = require('../services/achievementService');
const { validateCreateAchievement } = require('../validators/achievementValidator');
const { successResponse, errorResponse } = require('../utils/response');

const achievementController = {
  async getAchievements(req, res, next) {
    try {
      const filters = {
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        status: req.query.status,
        level: req.query.level,
        student_id: req.query.student_id ? Number(req.query.student_id) : undefined,
      };

      const list = await achievementService.getAchievements(filters, req.user);
      return successResponse(res, list, 'Achievements fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async getAchievementById(req, res, next) {
    try {
      const ach = await achievementService.getAchievementById(Number(req.params.id), req.user);
      return successResponse(res, ach, 'Achievement fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async createAchievement(req, res, next) {
    try {
      const { errors } = validateCreateAchievement(req.body);
      if (errors.length > 0) {
        return errorResponse(res, errors.join(' '), 400);
      }

      const created = await achievementService.createAchievement(req.body, req.user);
      return successResponse(res, created, 'Achievement submitted successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  async updatePending(req, res, next) {
    try {
      const updated = await achievementService.updatePendingAchievement(
        Number(req.params.id),
        req.body,
        req.user
      );
      return successResponse(res, updated, 'Achievement updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  async resubmit(req, res, next) {
    try {
      const resubmitted = await achievementService.resubmitAchievement(
        Number(req.params.id),
        req.body,
        req.user
      );
      return successResponse(res, resubmitted, 'Achievement resubmitted for verification.');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = achievementController;
