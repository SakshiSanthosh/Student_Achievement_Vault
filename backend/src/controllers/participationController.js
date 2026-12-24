'use strict';

const participationService = require('../services/participationService');
const { successResponse } = require('../utils/response');

const participationController = {
  async getMyParticipations(req, res, next) {
    try {
      const filters = {
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        category: req.query.category,
        level: req.query.level,
      };
      const list = await participationService.getMyParticipations(filters, req.user);
      return successResponse(res, list, 'Participation records fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async getParticipationById(req, res, next) {
    try {
      const record = await participationService.getParticipationById(Number(req.params.id), req.user);
      return successResponse(res, record, 'Participation record fetched successfully.');
    } catch (err) {
      next(err);
    }
  },

  async createParticipation(req, res, next) {
    try {
      const created = await participationService.createParticipation(req.body, req.user);
      return successResponse(
        res,
        created,
        'Participation certificate saved directly without verification required.',
        201
      );
    } catch (err) {
      next(err);
    }
  },

  async updateParticipation(req, res, next) {
    try {
      const updated = await participationService.updateParticipation(
        Number(req.params.id),
        req.body,
        req.user
      );
      return successResponse(res, updated, 'Participation record updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  async deleteParticipation(req, res, next) {
    try {
      const result = await participationService.deleteParticipation(Number(req.params.id), req.user);
      return successResponse(res, result, 'Participation record deleted successfully.');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = participationController;
