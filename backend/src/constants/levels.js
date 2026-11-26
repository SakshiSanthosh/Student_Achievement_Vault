/**
 * Achievement Levels Constants for Student Achievement Vault (SAV)
 * 
 * Strict Database CHECK Constraint:
 * - 'College'
 * - 'State'
 * - 'National'
 * - 'International'
 */

const LEVELS = Object.freeze({
  COLLEGE: 'College',
  STATE: 'State',
  NATIONAL: 'National',
  INTERNATIONAL: 'International',
});

const VALID_LEVELS = Object.freeze(Object.values(LEVELS));

function normalizeLevel(levelInput) {
  if (!levelInput || typeof levelInput !== 'string') return null;
  const upper = levelInput.trim().toUpperCase();

  switch (upper) {
    case 'COLLEGE':
    case 'INSTITUTE':
    case 'INSTITUTIONAL':
      return LEVELS.COLLEGE;
    case 'STATE':
    case 'ZONAL':
      return LEVELS.STATE;
    case 'NATIONAL':
      return LEVELS.NATIONAL;
    case 'INTERNATIONAL':
    case 'GLOBAL':
      return LEVELS.INTERNATIONAL;
    default:
      return VALID_LEVELS.includes(levelInput) ? levelInput : null;
  }
}

module.exports = {
  LEVELS,
  VALID_LEVELS,
  normalizeLevel,
};
