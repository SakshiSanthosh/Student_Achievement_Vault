'use strict';

const fileService = require('../services/fileService');
const db = require('../integrations/supabase/db');
const { successResponse, errorResponse } = require('../utils/response');
const logger = require('../utils/logger');

const fileController = {
  /**
   * POST /api/v1/files/certificate
   * Multipart: file field = 'file'
   * Body (optional): achievement_id
   */
  async uploadCertificate(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const achievementId = req.body.achievement_id ? Number(req.body.achievement_id) : null;
      const result = await fileService.uploadCertificate(req.file, req.user, { achievementId });

      // Optionally bind certificate_file_id to the achievement immediately
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { certificate_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/files/event-photo
   * Multipart: file field = 'file'
   * Body (optional): achievement_id
   */
  async uploadEventPhoto(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const achievementId = req.body.achievement_id ? Number(req.body.achievement_id) : null;
      const result = await fileService.uploadEventPhoto(req.file, req.user, { achievementId });

      // Optionally bind stage_photo_file_id to the achievement
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { stage_photo_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/files/photo
   * Multipart: file field = 'file'
   */
  async uploadPhoto(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const result = await fileService.uploadPhoto(req.file, req.user);

      // Update profile photo in users table
      if (result.fileId) {
        await db.updateUser(req.user.user_id, { photo_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/files/event-photo
   * Multipart: file field = 'file'
   * Body (optional): achievement_id
   */
  async uploadEventPhoto(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const achievementId = req.body.achievement_id ? Number(req.body.achievement_id) : null;
      const result = await fileService.uploadEventPhoto(req.file, req.user, { achievementId });

      // Optionally bind stage_photo_file_id to the achievement
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { stage_photo_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/files/poster/:posterId
   * Multipart: file field = 'file'
   */
  async uploadPoster(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const posterId = Number(req.params.posterId);
      if (!posterId || isNaN(posterId)) return errorResponse(res, 'Invalid poster ID.', 400);

      const result = await fileService.uploadPoster(req.file, req.user, posterId);

      // Bind poster_file_id to the poster record
      if (result.fileId) {
        await db.updatePoster(posterId, { poster_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/files/event-photo
   * Multipart: file field = 'file'
   * Body (optional): achievement_id
   */
  async uploadEventPhoto(req, res, next) {
    try {
      if (!req.file) return errorResponse(res, 'No file uploaded. Use multipart/form-data with field "file".', 400);

      const achievementId = req.body.achievement_id ? Number(req.body.achievement_id) : null;
      const result = await fileService.uploadEventPhoto(req.file, req.user, { achievementId });

      // Optionally bind stage_photo_file_id to the achievement
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { stage_photo_file_id: result.fileId });
      }

      successResponse(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/files/metadata/:fileId
   */
  async getFileMetadata(req, res, next) {
    try {
      const { fileId } = req.params;
      if (!fileId) return errorResponse(res, 'fileId is required.', 400);
      const data = await fileService.getFileMetadata(fileId);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/files/stream/:fileId
   * Streams the file directly from Google Drive.
   */
  async streamFile(req, res, next) {
    try {
      const { fileId } = req.params;
      if (!fileId) return errorResponse(res, 'fileId is required.', 400);

      const { stream, mimeType, filename } = await fileService.getFileStream(fileId);

      res.setHeader('Content-Type', mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${filename || fileId}"`);
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = fileController;
