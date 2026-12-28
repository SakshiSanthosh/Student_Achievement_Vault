'use strict';

const verificationService = require('../services/verificationService');
const { successResponse, errorResponse } = require('../utils/response');

const verificationController = {
  /**
   * GET /api/v1/verification/pending
   * Query params: ?category_id=<id>
   */
  async getPendingVerifications(req, res, next) {
    try {
      const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
      const data = await verificationService.getPendingVerifications(req.user, categoryId);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/verification/:achievementId/decide
   * Body: { decision, remarks }
   */
  async recordDecision(req, res, next) {
    try {
      const achievementId = Number(req.params.achievementId);
      if (!achievementId || isNaN(achievementId)) {
        return errorResponse(res, 'Invalid achievement ID.', 400);
      }
      const { decision, remarks } = req.body;
      const result = await verificationService.recordDecision(
        { achievementId, decision, remarks },
        req.user,
        req.authToken
      );
      successResponse(res, result, result?.message || 'Verification decision recorded successfully.', 200);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/verification/:achievementId/history
   */
  async getVerificationHistory(req, res, next) {
    try {
      const achievementId = Number(req.params.achievementId);
      if (!achievementId || isNaN(achievementId)) {
        return errorResponse(res, 'Invalid achievement ID.', 400);
      }
      const data = await verificationService.getVerificationHistory(achievementId, req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = verificationController;
