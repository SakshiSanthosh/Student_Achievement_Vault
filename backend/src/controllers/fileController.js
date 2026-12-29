'use strict';

const fileService = require('../services/fileService');
const posterService = require('../services/posterService');
const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCoordinatorCategoryIds } = require('../constants/categories');
const { successResponse, errorResponse } = require('../utils/response');
const logger = require('../utils/logger');
const { isDemoAccount, buildUsersScopeMap, resolveRecordDemoScope, assertSameDemoScope } = require('../utils/demoScope');

async function assertCanBindAchievement(achievementId, user) {
  if (!achievementId || !user?.role) return;
  const achievement = db.getAchievementById ? await db.getAchievementById(achievementId) : null;
  if (!achievement) {
    throw Object.assign(new Error(`Achievement ${achievementId} not found.`), { statusCode: 404 });
  }
  const isAdmin = normalizeRole(user.role) === ROLES.ADMIN;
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
  const userRole = normalizeRole(user?.role);
  if (!user || !userRole) return;

  if (typeof fileId === 'string' && (fileId.includes('..') || /[\r\n\0]/.test(fileId))) {
    throw Object.assign(new Error('Invalid file identifier.'), { statusCode: 400 });
  }

  const parsed = storageService.parseFileRef(fileId);
  if (parsed && parsed.bucket === storageService.BUCKETS.PROFILE_PHOTOS) {
    return;
  }

  if (parsed && parsed.bucket === storageService.BUCKETS.POSTERS) {
    const candidates = [fileId, `sb:${parsed.bucket}/${parsed.path}`];
    const posters = db.getPosters ? await db.getPosters({}) : [];
    const matchingPosters = Array.isArray(posters)
      ? posters.filter((p) => candidates.includes(p.poster_file_id))
      : [];

    if (userRole === ROLES.ADMIN) {
      for (const poster of matchingPosters) {
        if (!(await posterService.canUserAccessPoster(poster, user))) {
          throw Object.assign(
            new Error('Access denied: You are not authorized to view this poster file across environments.'),
            { statusCode: 403 }
          );
        }
      }
      return;
    }

    if (matchingPosters.length === 0) {
      throw Object.assign(
        new Error('Access denied: Poster record not found or unauthorized.'),
        { statusCode: 403 }
      );
    }

    for (const poster of matchingPosters) {
      if (await posterService.canUserAccessPoster(poster, user)) {
        return;
      }
    }

    throw Object.assign(
      new Error('Access denied: You are not authorized to view this poster file.'),
      { statusCode: 403 }
    );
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

  if (userRole === ROLES.ADMIN) {
    if (matchingAchievements.length > 0) {
      let usersMap = new Map();
      if (db.getUsers) {
        try {
          usersMap = buildUsersScopeMap(await db.getUsers({}));
        } catch {
          // ignore
        }
      }
      const actorIsDemo = isDemoAccount(user);
      const allSameScope = matchingAchievements.every((a) => resolveRecordDemoScope(a, usersMap) === actorIsDemo);
      if (!allSameScope) {
        throw Object.assign(
          new Error('Access denied: Cross-environment certificate access is prohibited.'),
          { statusCode: 403 }
        );
      }
    }
    return;
  }

  if (userRole === ROLES.COORDINATOR) {
    const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
    if (assignedCatIds.length === 0) {
      throw Object.assign(new Error('Access denied: Coordinator has no assigned category.'), { statusCode: 403 });
    }
    const allowed = matchingAchievements.some((a) => assignedCatIds.includes(Number(a.category_id)));
    if (!allowed) {
      throw Object.assign(new Error('Access denied: File is outside your assigned category.'), { statusCode: 403 });
    }
    return;
  }

  if (userRole === ROLES.FACULTY) {
    throw Object.assign(
      new Error('Access denied: Faculty accounts do not have application access.'),
      { statusCode: 403 }
    );
  }

  if (userRole === ROLES.HOD) {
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
    const allowed = matchingAchievements.some((a) => Number(ownerDepts.get(a.student_id)) === Number(user.dept_id));
    if (!allowed) {
      throw Object.assign(new Error('Access denied: File does not belong to your department.'), { statusCode: 403 });
    }
    return;
  }

  // Student check:
  // Students (including team leaders/members) can ONLY read their own private files.
  // No team-member exception is allowed to read another student's private certificate.
  const ownerMatch =
    parsed && parsed.bucket === storageService.BUCKETS.CERTIFICATES
      ? parsed.path.match(/^(?:students|event-photos)\/(\d+)\//)
      : null;
  const pathOwnerId = ownerMatch ? Number(ownerMatch[1]) : null;

  if (pathOwnerId && pathOwnerId === Number(user.user_id)) {
    return;
  }

  for (const ach of matchingAchievements) {
    if (ach.student_id === user.user_id && (!pathOwnerId || pathOwnerId === Number(user.user_id))) {
      return;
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

      await posterService.getPosterById(posterId, req.user);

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
      const safeFilename = String(filename || 'document').replace(/[\r\n"\\\/;]+/g, '_');

      res.setHeader('Content-Type', mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
      stream.on('error', (streamErr) => {
        if (!res.headersSent) {
          return next(streamErr);
        }
        res.destroy(streamErr);
      });
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = fileController;
