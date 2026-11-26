const { uploadFileToDrive, getDriveFileMetadata, getDriveFileStream, deleteDriveFile } = require('../integrations/googleDrive/driveService');
const logger = require('../utils/logger');

const fileService = {
  async uploadCertificate(file, user, metadata = {}) {
    if (!file) throw new Error('No file provided for certificate upload.');

    const result = await uploadFileToDrive({
      buffer: file.buffer,
      filename: `CERT_${user.user_id}_${Date.now()}_${file.originalname}`,
      mimeType: file.mimetype,
      folderType: 'certificates',
      metadata: {
        studentId: String(user.user_id),
        studentUsn: user.usn_or_emp_id || '',
        ...metadata,
      },
    });

    return result;
  },

  async uploadPhoto(file, user) {
    if (!file) throw new Error('No file provided for photo upload.');

    const result = await uploadFileToDrive({
      buffer: file.buffer,
      filename: `PHOTO_${user.user_id}_${Date.now()}_${file.originalname}`,
      mimeType: file.mimetype,
      folderType: 'photos',
      metadata: {
        userId: String(user.user_id),
      },
    });

    return result;
  },

  async uploadEventPhoto(file, user, metadata = {}) {
    if (!file) throw new Error('No file provided for event photo upload.');

    const result = await uploadFileToDrive({
      buffer: file.buffer,
      filename: `EVENT_${user.user_id}_${Date.now()}_${file.originalname}`,
      mimeType: file.mimetype,
      folderType: 'photos',
      metadata: {
        userId: String(user.user_id),
        ...metadata,
      },
    });

    return result;
  },

  async uploadPoster(file, user, posterId) {
    if (!file) throw new Error('No file provided for poster upload.');

    const result = await uploadFileToDrive({
      buffer: file.buffer,
      filename: `POSTER_${posterId || Date.now()}_${Date.now()}.png`,
      mimeType: file.mimetype,
      folderType: 'posters',
      metadata: {
        generatedBy: String(user.user_id),
        posterId: String(posterId || ''),
      },
    });

    return result;
  },

  async getFileMetadata(fileId) {
    return await getDriveFileMetadata(fileId);
  },

  async getFileStream(fileId) {
    return await getDriveFileStream(fileId);
  },

  async deleteFile(fileId) {
    return await deleteDriveFile(fileId);
  },
};

module.exports = fileService;
