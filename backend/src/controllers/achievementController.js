const achievementService = require('../services/achievementService');
const { validateCreateAchievement } = require('../validators/achievementValidator');
const { successResponse, errorResponse } = require('../utils/response');

const achievementController = {
  async getAchievements(req, res, next) {
    try {
      const rawYear = req.query.achievement_year !== undefined ? req.query.achievement_year : req.query.year;
      const filters = {
        dept_id: req.query.dept_id ? Number(req.query.dept_id) : undefined,
        department: req.query.department,
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        category: req.query.category,
        status: req.query.status,
        level: req.query.level,
        type: req.query.type,
        search: req.query.search,
        student_id: req.query.student_id ? Number(req.query.student_id) : undefined,
        ...(rawYear !== undefined && rawYear !== '' ? { achievement_year: rawYear } : {}),
      };

      const list = await achievementService.getAchievements(filters, req.user);
      return successResponse(res, list, 'Achievements fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async getAchievementById(req, res, next) {
    try {
      const achievementId = Number(req.params.id);
      if (!Number.isInteger(achievementId) || achievementId <= 0) {
        return errorResponse(res, 'Invalid achievement ID.', 400);
      }
      const ach = await achievementService.getAchievementById(achievementId, req.user);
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
      const achievementId = Number(req.params.id);
      if (!Number.isInteger(achievementId) || achievementId <= 0) {
        return errorResponse(res, 'Invalid achievement ID.', 400);
      }
      const updated = await achievementService.updatePendingAchievement(
        achievementId,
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
      const achievementId = Number(req.params.id);
      if (!Number.isInteger(achievementId) || achievementId <= 0) {
        return errorResponse(res, 'Invalid achievement ID.', 400);
      }
      const resubmitted = await achievementService.resubmitAchievement(
        achievementId,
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
