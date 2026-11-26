/**
 * Role Constants for Student Achievement Vault (SAV)
 * 
 * Strict Database Source of Truth: Database stores roles in Title Case:
 * - 'Student'
 * - 'Faculty'
 * - 'Coordinator'
 * - 'Hod'
 * - 'Admin'
 */

const ROLES = Object.freeze({
  STUDENT: 'Student',
  FACULTY: 'Faculty',
  COORDINATOR: 'Coordinator',
  HOD: 'Hod',
  ADMIN: 'Admin',
});

// Normalized list of valid roles
const VALID_ROLES = Object.freeze(Object.values(ROLES));

/**
 * Maps incoming client role string (e.g. 'STUDENT', 'coordinator', 'HOD') 
 * to the exact Title Case role stored in PostgreSQL public.users.role.
 * Returns null if the role cannot be recognized.
 */
function normalizeRole(roleInput) {
  if (!roleInput || typeof roleInput !== 'string') return null;
  const upper = roleInput.trim().toUpperCase();

  switch (upper) {
    case 'STUDENT':
      return ROLES.STUDENT;
    case 'FACULTY':
      return ROLES.FACULTY;
    case 'COORDINATOR':
      return ROLES.COORDINATOR;
    case 'HOD':
      return ROLES.HOD;
    case 'ADMIN':
      return ROLES.ADMIN;
    default:
      // Direct case-sensitive check
      return VALID_ROLES.includes(roleInput) ? roleInput : null;
  }
}

/**
 * Maps database Title Case role to frontend display/uppercase label
 */
function toFrontendRole(dbRole) {
  if (!dbRole) return null;
  switch (dbRole) {
    case ROLES.STUDENT:
      return 'STUDENT';
    case ROLES.FACULTY:
      return 'FACULTY';
    case ROLES.COORDINATOR:
      return 'COORDINATOR';
    case ROLES.HOD:
      return 'HOD';
    case ROLES.ADMIN:
      return 'ADMIN';
    default:
      return String(dbRole).toUpperCase();
  }
}

module.exports = {
  ROLES,
  VALID_ROLES,
  normalizeRole,
  toFrontendRole,
};

