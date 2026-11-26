require('dotenv').config();

const env = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',

  // Supabase Configuration
  SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',

  // Google Drive REST API Configuration
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/files/oauth2callback',
  GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN || '',
  
  // Google Service Account (Alternative Server-to-Server flow)
  GOOGLE_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n'),

  // Drive Dedicated Folders
  GOOGLE_DRIVE_CERTIFICATES_FOLDER_ID: process.env.GOOGLE_DRIVE_CERTIFICATES_FOLDER_ID || '',
  GOOGLE_DRIVE_PHOTOS_FOLDER_ID: process.env.GOOGLE_DRIVE_PHOTOS_FOLDER_ID || '',
  GOOGLE_DRIVE_POSTERS_FOLDER_ID: process.env.GOOGLE_DRIVE_POSTERS_FOLDER_ID || '',

  // File Upload Limits
  MAX_FILE_SIZE_BYTES: Number(process.env.MAX_FILE_SIZE_BYTES) || 10 * 1024 * 1024, // 10MB
  ALLOWED_FILE_TYPES: (process.env.ALLOWED_FILE_TYPES || 'image/jpeg,image/png,image/webp,application/pdf').split(','),
};

// Validate critical configurations
function validateConfig() {
  const missing = [];
  if (!env.SUPABASE_URL && env.NODE_ENV === 'production') missing.push('SUPABASE_URL');
  if (!env.SUPABASE_ANON_KEY && env.NODE_ENV === 'production') missing.push('SUPABASE_ANON_KEY');
  
  if (missing.length > 0) {
    console.warn(`[WARN] Missing critical environment variables: ${missing.join(', ')}`);
  }
}

validateConfig();

module.exports = env;
