const multer = require('multer');
const env = require('../config/env');

// Store files in memory so they can be processed/streamed directly to Google Drive or Supabase Storage
const storage = multer.memoryStorage();

// Validate file type
function fileFilter(req, file, cb) {
  if (env.ALLOWED_FILE_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(`Unsupported file type '${file.mimetype}'. Allowed: ${env.ALLOWED_FILE_TYPES.join(', ')}`),
      false
    );
  }
}

const upload = multer({
  storage,
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES, // 10MB default
  },
  fileFilter,
});

module.exports = upload;
module.exports.upload = upload;
