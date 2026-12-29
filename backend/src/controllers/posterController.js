'use strict';

const posterService = require('../services/posterService');
const { validateSavePoster } = require('../validators/posterValidator');
const { successResponse, errorResponse } = require('../utils/response');

const posterController = {
  /**
   * GET /api/v1/posters/templates
   */
  async getTemplates(req, res, next) {
    try {
      const data = await posterService.getTemplates(req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/posters/templates
   */
  async createTemplate(req, res, next) {
    try {
      const data = await posterService.createTemplate(req.body, req.user);
      successResponse(res, data, 'Poster template created successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/v1/posters/templates/:templateId
   */
  async updateTemplate(req, res, next) {
    try {
      const templateId = Number(req.params.templateId);
      if (!templateId || isNaN(templateId)) return errorResponse(res, 'Invalid template ID.', 400);
      const data = await posterService.updateTemplate(templateId, req.body, req.user);
      successResponse(res, data, 'Poster template updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/v1/posters/templates/:templateId/toggle
   */
  async toggleTemplateStatus(req, res, next) {
    try {
      const templateId = Number(req.params.templateId);
      if (!templateId || isNaN(templateId)) return errorResponse(res, 'Invalid template ID.', 400);
      const data = await posterService.toggleTemplateStatus(templateId, req.user);
      successResponse(res, data, 'Poster template status updated.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/v1/posters/templates/:templateId
   */
  async deleteTemplate(req, res, next) {
    try {
      const templateId = Number(req.params.templateId);
      if (!templateId || isNaN(templateId)) return errorResponse(res, 'Invalid template ID.', 400);
      await posterService.deleteTemplate(templateId, req.user);
      successResponse(res, { deleted: true, template_id: templateId });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/posters
   * Query: ?achievement_id=&generated_by=
   */
  async getPosters(req, res, next) {
    try {
      const filters = {};
      if (req.query.achievement_id) filters.achievement_id = Number(req.query.achievement_id);
      if (req.query.generated_by)   filters.generated_by   = Number(req.query.generated_by);
      const data = await posterService.getPosters(filters, req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/posters/:id
   */
  async getPosterById(req, res, next) {
    try {
      const posterId = Number(req.params.id);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);
      const data = await posterService.getPosterById(posterId, req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/posters  OR  PUT /api/v1/posters/:id
   * Body: { achievement_id, template_id, edit_data, poster_file_id, poster_id? }
   */
  async savePoster(req, res, next) {
    try {
      // On PUT, inject poster_id from URL params
      const posterData = { ...req.body };
      if (req.params.id !== undefined) {
        const parsedId = Number(req.params.id);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          return errorResponse(res, 'Invalid poster ID.', 400);
        }
        posterData.poster_id = parsedId;
      }

      const validationErrors = validateSavePoster(posterData);
      if (validationErrors.length > 0) {
        return errorResponse(res, validationErrors.join(' '), 400);
      }

      const data = await posterService.savePoster(posterData, req.user);
      successResponse(
        res,
        data,
        posterData.poster_id ? 'Poster updated successfully.' : 'Poster saved successfully.',
        posterData.poster_id ? 200 : 201
      );
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/v1/posters/:id/publish
   * Body: { is_published: true|false }
   */
  async publishPoster(req, res, next) {
    try {
      const posterId = Number(req.params.id);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);
      const { is_published } = req.body;
      const data = await posterService.publishPoster(posterId, Boolean(is_published), req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/v1/posters/:id
   */
  async deletePoster(req, res, next) {
    try {
      const posterId = Number(req.params.id);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);
      await posterService.deletePoster(posterId, req.user);
      successResponse(res, { deleted: true, poster_id: posterId });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/posters/public/:id
   * Authenticated alias for viewing authorized published posters (public access is strictly disabled).
   */
  async getPublicPosterById(req, res, next) {
    try {
      if (!req.user) {
        return errorResponse(res, 'Authentication required to view achievement posters.', 401);
      }
      const posterId = Number(req.params.id);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);
      const data = await posterService.getPosterById(posterId, req.user);
      if (!data.is_published) {
        return errorResponse(res, 'This poster is not currently published.', 403);
      }

      const responseData = { ...data };
      if (!responseData.poster_url && responseData.poster_file_id && String(responseData.poster_file_id).startsWith('sb:posters/')) {
        try {
          const storageService = require('../integrations/supabase/storageService');
          const path = String(responseData.poster_file_id).replace(/^sb:posters\//, '');
          responseData.poster_url = await storageService.getSignedUrl(storageService.BUCKETS.POSTERS, path, 86400);
        } catch (e) {
          // keep fallback
        }
      }

      successResponse(res, responseData);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/posters/:id/email
   * Body: { to, cc?, subject?, message?, includeLink?, sendCopy? }
   */
  async sendPosterEmail(req, res, next) {
    try {
      const posterId = Number(req.params.id);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);

      await posterService.getPosterById(posterId, req.user);

      const emailService = require('../services/emailService');
      const result = await emailService.sendPosterEmail({
        posterId,
        ...req.body,
      }, req.user);

      successResponse(res, result, result.message || 'Poster announcement dispatched.', 200);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = posterController;
