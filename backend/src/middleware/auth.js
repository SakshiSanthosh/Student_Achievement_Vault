const { supabase, supabaseAdmin } = require('../integrations/supabase/client');
const db = require('../integrations/supabase/db');
const { errorResponse } = require('../utils/response');
const logger = require('../utils/logger');
const env = require('../config/env');
const { ROLES, normalizeRole } = require('../constants/roles');
const { isDemoAccount, sanitizeDemoUserDisplay } = require('../utils/demoScope');

/**
 * Authentication Middleware:
 * 1. Extracts Bearer token from Authorization header.
 * 2. Validates token with Supabase Auth.
 * 3. Resolves application profile from public.users using auth_id.
 * 4. Attaches resolved profile to req.user.
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(res, 'Authentication required. Missing or malformed Authorization header.', 401);
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return errorResponse(res, 'Authentication token missing.', 401);
  }

  // Handle Mock/Development Test Tokens strictly in automated test runs
  if (env.NODE_ENV === 'test' && token.startsWith('mock_token_')) {
    const rolePart = token.replace('mock_token_', '').toLowerCase();
    let mockRole = 'Student';
    if (rolePart === 'coordinator') mockRole = 'Coordinator';
    else if (rolePart === 'faculty') mockRole = 'Faculty';
    else if (rolePart === 'admin') mockRole = 'Admin';
    else if (rolePart === 'hod') mockRole = 'Hod';

    req.user = {
      user_id: 1,
      auth_id: 'mock-auth-id-123',
      name: `Test ${mockRole}`,
      email: `${mockRole.toLowerCase()}@sode-edu.in`,
      role: mockRole,
      dept_id: 1,
      year_of_study: 3,
      is_active: true,
      usn_or_emp_id: mockRole === 'Student' ? '4MW24AD055' : 'EMP-001',
    };
    req.authToken = token;
    return next();
  }

  const authClient = supabaseAdmin || supabase;
  if (!authClient) {
    return errorResponse(res, 'Authentication service is currently unconfigured.', 503);
  }

  try {
    const { data: { user: authUser }, error: authError } = await authClient.auth.getUser(token);

    if (authError || !authUser) {
      logger.warn('Token validation failed', authError);
      return errorResponse(res, 'Invalid or expired session token.', 401);
    }

    // Lookup corresponding application user in public.users
    let appUser = await db.getUserByAuthId(authUser.id);

    // If not found by auth_id, attempt to match by email and auto-link if email is confirmed
    if (!appUser && authUser.email) {
      const candidate = await db.getUserByEmail(authUser.email);
      if (candidate && !candidate.auth_id && authUser.email_confirmed_at) {
        logger.info(`Auto-linking auth_id ${authUser.id} to user_id ${candidate.user_id}`);
        appUser = await db.linkAuthId(candidate.user_id, authUser.id);
      }
    }

    if (!appUser) {
      return errorResponse(
        res,
        'No institutional user profile linked to this authenticated identity. Contact administrator.',
        403
      );
    }

    if (!appUser.is_active) {
      return errorResponse(res, 'Your institutional account has been deactivated.', 403);
    }

    if (normalizeRole(appUser.role) === ROLES.FACULTY) {
      return errorResponse(
        res,
        'Access denied: Faculty accounts do not have application access.',
        403
      );
    }

    const canonicalRole = normalizeRole(appUser.role) || appUser.role;
    const rawUserWithScope = {
      ...appUser,
      role: canonicalRole,
      is_demo: isDemoAccount(appUser),
    };
    req.user = sanitizeDemoUserDisplay(rawUserWithScope);
    req.authToken = token;
    return next();
  } catch (err) {
    logger.error('Unexpected error in auth middleware', err);
    return errorResponse(res, 'Internal authentication verification error.', 500);
  }
}

module.exports = {
  authenticate,
};
