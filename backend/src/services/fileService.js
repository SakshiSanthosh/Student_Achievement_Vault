'use strict';

const { Readable } = require('stream');
const storageService = require('../integrations/supabase/storageService');
const { getDriveFileMetadata, getDriveFileStream, deleteDriveFile } = require('../integrations/googleDrive/driveService');
const logger = require('../utils/logger');

function sanitizeFilename(name = 'file') {
  return String(name).replace(/[^a-zA-Z0-9._-]/g, '_');
}

function parseSupabaseFileId(fileId) {
  return storageService.parseFileRef(fileId);
}

const fileService = {
  async uploadCertificate(file, user, metadata = {}) {
    if (!file) throw new Error('No file provided for certificate upload.');

    const safeName = sanitizeFilename(file.originalname || 'certificate.pdf');
    const storagePath = `students/${user.user_id}/CERT_${Date.now()}_${safeName}`;
    await storageService.uploadFile({
      bucket: storageService.BUCKETS.CERTIFICATES,
      path: storagePath,
      buffer: file.buffer,
      mimeType: file.mimetype,
      upsert: false,
    });

    const fileId = `sb:${storageService.BUCKETS.CERTIFICATES}/${storagePath}`;
    let signedUrl = null;
    try {
      signedUrl = await storageService.getSignedUrl(storageService.BUCKETS.CERTIFICATES, storagePath, 3600);
    } catch (e) {
      logger.warn('Could not sign certificate preview URL:', e.message);
    }

    return {
      fileId,
      bucket: storageService.BUCKETS.CERTIFICATES,
      path: storagePath,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      streamUrl: `/api/v1/files/stream/${encodeURIComponent(fileId)}`,
      signedUrl,
      metadata,
      isMock: false,
    };
  },

  async uploadPhoto(file, user) {
    if (!file) throw new Error('No file provided for photo upload.');

    const safeName = sanitizeFilename(file.originalname || 'profile.jpg');
    const storagePath = `students/profile_${user.user_id}_${Date.now()}_${safeName}`;
    await storageService.uploadFile({
      bucket: storageService.BUCKETS.PROFILE_PHOTOS,
      path: storagePath,
      buffer: file.buffer,
      mimeType: file.mimetype,
      upsert: true,
    });

    const fileId = `sb:${storageService.BUCKETS.PROFILE_PHOTOS}/${storagePath}`;
    let signedUrl = null;
    try {
      signedUrl = await storageService.getSignedUrl(storageService.BUCKETS.PROFILE_PHOTOS, storagePath, 3600);
    } catch (e) {
      logger.warn('Could not sign profile photo URL:', e.message);
    }

    return {
      fileId,
      bucket: storageService.BUCKETS.PROFILE_PHOTOS,
      path: storagePath,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      streamUrl: `/api/v1/files/stream/${encodeURIComponent(fileId)}`,
      signedUrl,
      isMock: false,
    };
  },

  async uploadEventPhoto(file, user, metadata = {}) {
    if (!file) throw new Error('No file provided for event photo upload.');

    const safeName = sanitizeFilename(file.originalname || 'event.jpg');
    const storagePath = `event-photos/${user.user_id}/EVENT_${Date.now()}_${safeName}`;
    await storageService.uploadFile({
      bucket: storageService.BUCKETS.CERTIFICATES,
      path: storagePath,
      buffer: file.buffer,
      mimeType: file.mimetype,
      upsert: false,
    });

    const fileId = `sb:${storageService.BUCKETS.CERTIFICATES}/${storagePath}`;
    let signedUrl = null;
    try {
      signedUrl = await storageService.getSignedUrl(storageService.BUCKETS.CERTIFICATES, storagePath, 3600);
    } catch (e) {
      logger.warn('Could not sign event photo URL:', e.message);
    }

    return {
      fileId,
      bucket: storageService.BUCKETS.CERTIFICATES,
      path: storagePath,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      streamUrl: `/api/v1/files/stream/${encodeURIComponent(fileId)}`,
      signedUrl,
      metadata,
      isMock: false,
    };
  },

  async uploadPoster(file, user, posterId) {
    if (!file) throw new Error('No file provided for poster upload.');

    const safeName = sanitizeFilename(file.originalname || `POSTER_${posterId || Date.now()}.png`);
    const storagePath = `posters/POSTER_${posterId || Date.now()}_${Date.now()}_${safeName}`;
    await storageService.uploadFile({
      bucket: storageService.BUCKETS.POSTERS,
      path: storagePath,
      buffer: file.buffer,
      mimeType: file.mimetype,
      upsert: true,
    });

    const fileId = `sb:${storageService.BUCKETS.POSTERS}/${storagePath}`;
    let signedUrl = null;
    try {
      signedUrl = await storageService.getSignedUrl(storageService.BUCKETS.POSTERS, storagePath, 86400);
    } catch (e) {
      logger.warn('Could not sign poster URL:', e.message);
    }

    return {
      fileId,
      bucket: storageService.BUCKETS.POSTERS,
      path: storagePath,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      streamUrl: `/api/v1/files/stream/${encodeURIComponent(fileId)}`,
      publicUrl: storageService.getPublicUrl(storageService.BUCKETS.POSTERS, storagePath),
      signedUrl,
      isMock: false,
    };
  },

  async getFileMetadata(fileId) {
    const parsed = parseSupabaseFileId(fileId);
    if (parsed) {
      return {
        id: fileId,
        bucket: parsed.bucket,
        path: parsed.path,
        name: parsed.path.split('/').pop(),
        storage: 'supabase',
      };
    }
    return await getDriveFileMetadata(fileId);
  },

  async getFileStream(fileId) {
    const parsed = parseSupabaseFileId(fileId);
    if (parsed) {
      const blob = await storageService.downloadFile(parsed.bucket, parsed.path);
      const buffer = Buffer.from(await blob.arrayBuffer());
      return {
        stream: Readable.from(buffer),
        mimeType: blob.type || 'application/octet-stream',
        filename: parsed.path.split('/').pop(),
      };
    }
    return await getDriveFileStream(fileId);
  },

  async deleteFile(fileId) {
    const parsed = parseSupabaseFileId(fileId);
    if (parsed) {
      return await storageService.deleteFile(parsed.bucket, parsed.path);
    }
    return await deleteDriveFile(fileId);
  },
};

module.exports = fileService;
