/**
 * Status Constants for Student Achievement Vault (SAV)
 * 
 * Strict Database Source of Truth:
 * - 'Pending'
 * - 'Verified'
 * - 'Rejected'
 */

const STATUS = Object.freeze({
  PENDING: 'Pending',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
});

const VALID_STATUSES = Object.freeze(Object.values(STATUS));

function isValidStatus(status) {
  return VALID_STATUSES.includes(status);
}

module.exports = {
  STATUS,
  VALID_STATUSES,
  isValidStatus,
};
