const { createClient } = require('@supabase/supabase-js');
const env = require('../../config/env');
const logger = require('../../utils/logger');

let supabase = null;
let supabaseAdmin = null;

if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
  try {
    supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    logger.info('Supabase client initialized with anonymous key');
  } catch (err) {
    logger.error('Failed to initialize Supabase client', err);
  }
} else {
  logger.warn('SUPABASE_URL or SUPABASE_ANON_KEY missing. Supabase client unconfigured.');
}

if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    logger.info('Supabase Admin client initialized with service-role key');
  } catch (err) {
    logger.error('Failed to initialize Supabase Admin client', err);
  }
}

/**
 * Returns a client configured with the caller's JWT token
 * This ensures user-level RLS policies are preserved when executing queries!
 */
function getClientWithAuth(token) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

module.exports = {
  supabase,
  supabaseAdmin,
  getClientWithAuth,
};
