const { errorResponse } = require('../utils/response');
const logger = require('../utils/logger');

/**
 * Centralized Error Handling Middleware
 */
function errorHandler(err, req, res, next) {
  logger.error(`Unhandled Error: ${err.message}`, err);

  // Handle Multer upload errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return errorResponse(res, 'File exceeds maximum allowed size (10MB).', 400);
    }
    return errorResponse(res, `File upload error: ${err.message}`, 400);
  }

  // Handle SyntaxError in request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return errorResponse(res, 'Invalid JSON payload structure.', 400);
  }

  // Custom status code if provided on error object
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal server error occurred.';

  return errorResponse(res, message, statusCode, process.env.NODE_ENV === 'development' ? err.stack : null);
}

module.exports = {
  errorHandler,
};
