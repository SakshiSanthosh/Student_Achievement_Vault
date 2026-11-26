const { Readable } = require('stream');
const { getDriveClient } = require('./client');
const env = require('../../config/env');
const logger = require('../../utils/logger');

/**
 * Buffer to Stream converter
 */
function bufferToStream(buffer) {
  const stream = new Readable();
  stream.push(buffer);
  stream.push(null);
  return stream;
}

/**
 * Resolves the appropriate Drive Folder ID based on file type
 */
function resolveFolderId(folderType) {
  switch (folderType) {
    case 'certificates':
      return env.GOOGLE_DRIVE_CERTIFICATES_FOLDER_ID || null;
    case 'photos':
    case 'profile-photos':
      return env.GOOGLE_DRIVE_PHOTOS_FOLDER_ID || null;
    case 'posters':
      return env.GOOGLE_DRIVE_POSTERS_FOLDER_ID || null;
    default:
      return null;
  }
}

/**
 * Uploads a file buffer to Google Drive
 */
async function uploadFileToDrive({ buffer, filename, mimeType, folderType = 'certificates', metadata = {} }) {
  const drive = getDriveClient();
  if (!drive) {
    // Graceful fallback for unconfigured Google Drive environment (e.g. testing)
    logger.warn('Google Drive not configured. Generating synthetic file ID for file: ' + filename);
    const mockFileId = `GDRIVE_MOCK_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    return {
      fileId: mockFileId,
      name: filename,
      mimeType,
      size: buffer.length,
      webViewLink: `https://drive.google.com/file/d/${mockFileId}/view`,
      webContentLink: `https://drive.google.com/uc?id=${mockFileId}&export=download`,
      isMock: true,
    };
  }

  const folderId = resolveFolderId(folderType);
  const fileMetadata = {
    name: filename,
    parents: folderId ? [folderId] : undefined,
    properties: {
      uploadedAt: new Date().toISOString(),
      ...metadata,
    },
  };

  const media = {
    mimeType,
    body: bufferToStream(buffer),
  };

  const response = await drive.files.create({
    requestBody: fileMetadata,
    media,
    fields: 'id, name, mimeType, size, webViewLink, webContentLink',
  });

  logger.info(`File uploaded successfully to Google Drive with ID: ${response.data.id}`);

  return {
    fileId: response.data.id,
    name: response.data.name,
    mimeType: response.data.mimeType,
    size: response.data.size,
    webViewLink: response.data.webViewLink,
    webContentLink: response.data.webContentLink,
    isMock: false,
  };
}

/**
 * Retrieves file metadata from Google Drive
 */
async function getDriveFileMetadata(fileId) {
  const drive = getDriveClient();
  if (!drive) {
    return {
      id: fileId,
      name: 'sample_certificate.pdf',
      mimeType: 'application/pdf',
      isMock: true,
    };
  }

  const response = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, size, createdTime, modifiedTime, webViewLink',
  });

  return response.data;
}

/**
 * Downloads / streams file from Google Drive
 */
async function getDriveFileStream(fileId) {
  const drive = getDriveClient();
  if (!drive) {
    throw new Error('Google Drive integration is unconfigured.');
  }

  const response = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );

  return response.data;
}

/**
 * Deletes a file from Google Drive
 */
async function deleteDriveFile(fileId) {
  const drive = getDriveClient();
  if (!drive) return true;

  try {
    await drive.files.delete({ fileId });
    logger.info(`Google Drive file ${fileId} deleted successfully.`);
    return true;
  } catch (err) {
    logger.error(`Failed to delete Google Drive file ${fileId}`, err);
    throw err;
  }
}

module.exports = {
  uploadFileToDrive,
  getDriveFileMetadata,
  getDriveFileStream,
  deleteDriveFile,
};
