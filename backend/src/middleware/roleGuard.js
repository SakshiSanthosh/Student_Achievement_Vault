const { errorResponse } = require('../utils/response');
const { ROLES, normalizeRole } = require('../constants/roles');

/**
 * Role-Based Access Control Middleware
 * @param {Array<string>|string} allowedRoles
 */
function requireRole(allowedRoles) {
  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  const normalizedAllowed = rolesArray.map(r => normalizeRole(r)).filter(Boolean);

  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 'Authentication required before role verification.', 401);
    }

    if (!req.user.is_active && req.user.approval_status !== 'Pending') {
      return errorResponse(res, 'User account is deactivated.', 403);
    }

    const userRole = normalizeRole(req.user.role);

    if (userRole === ROLES.FACULTY) {
      return errorResponse(
        res,
        'Access denied: Faculty accounts do not have application access.',
        403
      );
    }

    // Check if user's role is in the allowed list
    if (!normalizedAllowed.includes(userRole)) {
      return errorResponse(
        res,
        `Access denied. Role '${req.user.role}' is not authorized for this resource. Required: [${normalizedAllowed.join(', ')}]`,
        403
      );
    }

    next();
  };
}

/**
 * Ensures user is active.
 * Supports both direct middleware `requireActiveUser` and factory call `requireActiveUser()`.
 */
function requireActiveUser(req, res, next) {
  if (!req || typeof req !== 'object' || !req.headers) {
    return (actualReq, actualRes, actualNext) => requireActiveUser(actualReq, actualRes, actualNext);
  }
  if (!req.user) {
    return errorResponse(res, 'Authentication required.', 401);
  }
  if (!req.user.is_active && req.user.approval_status !== 'Pending') {
    return errorResponse(res, 'Account is inactive. Operation blocked.', 403);
  }
  if (normalizeRole(req.user.role) === ROLES.FACULTY) {
    return errorResponse(res, 'Access denied: Faculty accounts do not have application access.', 403);
  }
  next();
}

module.exports = {
  requireRole,
  requireActiveUser,
};
