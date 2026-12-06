'use strict';

const fileService = require('../services/fileService');
const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { successResponse, errorResponse } = require('../utils/response');
const logger = require('../utils/logger');

async function assertCanBindAchievement(achievementId, user) {
  if (!achievementId || !user?.role) return;
  const achievement = db.getAchievementById ? await db.getAchievementById(achievementId) : null;
  if (!achievement) {
    throw Object.assign(new Error(`Achievement ${achievementId} not found.`), { statusCode: 404 });
  }
  const isAdmin = user.role === ROLES.ADMIN;
  if (!isAdmin && achievement.student_id !== user.user_id) {
    throw Object.assign(
      new Error('Forbidden: You can only attach files to your own achievements.'),
      { statusCode: 403 }
    );
  }
  if (!isAdmin && achievement.status === STATUS.VERIFIED) {
    throw Object.assign(
      new Error('Verified achievements cannot have their proof files modified.'),
      { statusCode: 409 }
    );
  }
}

async function assertCanAccessFile(fileId, user) {
  if (!user || !user.role) return;

  if (typeof fileId === 'string' && (fileId.includes('..') || /[\r\n\0]/.test(fileId))) {
    throw Object.assign(new Error('Invalid file identifier.'), { statusCode: 400 });
  }

  const parsed = storageService.parseFileRef(fileId);
  if (parsed && parsed.bucket === storageService.BUCKETS.PROFILE_PHOTOS) {
    return;
  }

  if (parsed && parsed.bucket === storageService.BUCKETS.POSTERS) {
    if (user.role === ROLES.ADMIN || user.role === ROLES.COORDINATOR) {
      return;
    }
    const candidates = [fileId, `sb:${parsed.bucket}/${parsed.path}`];
    const posters = db.getPosters ? await db.getPosters({}) : [];
    const isPublishedPoster = Array.isArray(posters) && posters.some(
      (p) => p.is_published === true && candidates.includes(p.poster_file_id)
    );
    if (!isPublishedPoster) {
      throw Object.assign(
        new Error('Access denied: Unpublished posters are restricted to Coordinators and Administrators.'),
        { statusCode: 403 }
      );
    }
    return;
  }

  if (user.role === ROLES.ADMIN) {
    return;
  }

  const candidates = [fileId];
  if (parsed) {
    candidates.push(`sb:${parsed.bucket}/${parsed.path}`);
  }

  let matchingAchievements = [];
  if (db.getAchievements) {
    try {
      const all = await db.getAchievements({});
      if (Array.isArray(all)) {
        matchingAchievements = all.filter(
          (a) => candidates.includes(a.certificate_file_id) || candidates.includes(a.stage_photo_file_id)
        );
      }
    } catch (e) {
      logger.warn('Failed achievement lookup during file authorization check:', e.message);
    }
  }

  if (user.role === ROLES.COORDINATOR) {
    const assignment = db.getCoordinatorCategory ? await db.getCoordinatorCategory(user.user_id) : null;
    if (!assignment) {
      throw Object.assign(new Error('Access denied: Coordinator has no assigned category.'), { statusCode: 403 });
    }
    const allowed = matchingAchievements.some((a) => a.category_id === assignment.category_id);
    if (!allowed) {
      throw Object.assign(new Error('Access denied: File is outside your assigned category.'), { statusCode: 403 });
    }
    return;
  }

  if (user.role === ROLES.HOD || user.role === ROLES.FACULTY) {
    if (!user.dept_id) {
      throw Object.assign(
        new Error(`Access denied: ${user.role} account has no assigned department.`),
        { statusCode: 403 }
      );
    }
    if (matchingAchievements.length === 0) {
      throw Object.assign(new Error('Access denied: You are not authorized to access this file.'), { statusCode: 403 });
    }
    const users = db.getUsers ? await db.getUsers({}) : [];
    const ownerDepts = new Map((users || []).map((u) => [u.user_id, u.dept_id]));
    const allowed = matchingAchievements.some((a) => ownerDepts.get(a.student_id) === user.dept_id);
    if (!allowed) {
      throw Object.assign(new Error('Access denied: File does not belong to your department.'), { statusCode: 403 });
    }
    return;
  }

  // Student check:
  // 1) If path identifies another student's private folder (students/<id>/ or event-photos/<id>/),
  //    caller only gets access via shared team membership on an achievement owned by <id> (or own upload).
  const ownerMatch =
    parsed && parsed.bucket === storageService.BUCKETS.CERTIFICATES
      ? parsed.path.match(/^(?:students|event-photos)\/(\d+)\//)
      : null;
  const pathOwnerId = ownerMatch ? Number(ownerMatch[1]) : null;

  if (pathOwnerId && pathOwnerId === Number(user.user_id)) {
    return;
  }

  for (const ach of matchingAchievements) {
    // Prevent a team lead or any user from accessing a file located under ANOTHER student's private folder
    // unless that owner (<pathOwnerId>) is explicitly part of the same shared team achievement
    if (ach.student_id === user.user_id) {
      if (!pathOwnerId || pathOwnerId === Number(user.user_id)) {
        return;
      }
      // If path belongs to teammate pathOwnerId, team lead still must NOT read teammate's private cert
      continue;
    }

    if (ach.team_id && db.getTeamMembers) {
      try {
        const members = (await db.getTeamMembers(ach.team_id)) || [];
        const callerIsMember = members.some((m) => m.student_id === user.user_id);
        if (callerIsMember && (!pathOwnerId || pathOwnerId === Number(ach.student_id))) {
          return;
        }
      } catch (e) {
        // ignore team lookup error
      }
    }
  }

  throw Object.assign(new Error('Access denied: You are not authorized to access this file.'), { statusCode: 403 });
}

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
      await assertCanBindAchievement(achievementId, req.user);

      const result = await fileService.uploadCertificate(req.file, req.user, { achievementId });

      // Optionally bind certificate_file_id to the achievement immediately
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { certificate_file_id: result.fileId });
      }

      successResponse(res, result, 'Uploaded successfully.', 201);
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
      await assertCanBindAchievement(achievementId, req.user);

      const result = await fileService.uploadEventPhoto(req.file, req.user, { achievementId });

      // Optionally bind stage_photo_file_id to the achievement
      if (achievementId && result.fileId) {
        await db.updateAchievement(achievementId, { stage_photo_file_id: result.fileId });
      }

      successResponse(res, result, 'Uploaded successfully.', 201);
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

      successResponse(res, result, 'Uploaded successfully.', 201);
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

      successResponse(res, result, 'Uploaded successfully.', 201);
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
      await assertCanAccessFile(fileId, req.user);
      const data = await fileService.getFileMetadata(fileId);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/files/stream/:fileId
   * Streams the file directly from Google Drive or Supabase Storage.
   */
  async streamFile(req, res, next) {
    try {
      const { fileId } = req.params;
      if (!fileId) return errorResponse(res, 'fileId is required.', 400);

      await assertCanAccessFile(fileId, req.user);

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
