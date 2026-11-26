const { google } = require('googleapis');
const env = require('../../config/env');
const logger = require('../../utils/logger');

let driveClient = null;

function initializeGoogleDrive() {
  try {
    // 1. Try Service Account Authentication (Server-to-Server)
    if (env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY) {
      const auth = new google.auth.JWT({
        email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        key: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
        scopes: ['https://www.googleapis.com/auth/drive'],
      });
      driveClient = google.drive({ version: 'v3', auth });
      logger.info('Google Drive client initialized via Service Account');
      return driveClient;
    }

    // 2. Try OAuth2 Refresh Token Authentication
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN) {
      const oauth2Client = new google.auth.OAuth2(
        env.GOOGLE_CLIENT_ID,
        env.GOOGLE_CLIENT_SECRET,
        env.GOOGLE_REDIRECT_URI
      );
      oauth2Client.setCredentials({ refresh_token: env.GOOGLE_REFRESH_TOKEN });
      driveClient = google.drive({ version: 'v3', auth: oauth2Client });
      logger.info('Google Drive client initialized via OAuth2 Refresh Token');
      return driveClient;
    }

    logger.warn('Google Drive credentials not provided. Google Drive client is in mock/unconfigured mode.');
    return null;
  } catch (error) {
    logger.error('Failed to initialize Google Drive client', error);
    return null;
  }
}

function getDriveClient() {
  if (!driveClient) {
    driveClient = initializeGoogleDrive();
  }
  return driveClient;
}

module.exports = {
  getDriveClient,
  initializeGoogleDrive,
};
