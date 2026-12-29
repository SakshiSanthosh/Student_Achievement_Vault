const { VALID_LEVELS, normalizeLevel } = require('../constants/levels');
const { resolveCategoryId } = require('../constants/categories');

// Student-editable allowlist for Pending achievements & resubmissions
const EDITABLE_FIELDS = Object.freeze([
  'title',
  'description',
  'level',
  'position',
  'achievement_date',
  'place',
  'organization_name',
  'certificate_file_id',
  'stage_photo_file_id',
]);

// Protected fields that can never be modified by students
const PROTECTED_FIELDS = Object.freeze([
  'achievement_id',
  'student_id',
  'team_id',
  'category_id',
  'status',
  'submitted_at',
  'legacy_achievement_id',
  'data_source',
  'is_demo',
  'auto_filled',
  'extraction_confidence',
  'name_match',
]);

function validatePrizePosition(position, errors, { required = false } = {}) {
  if (!position || typeof position !== 'string' || position.trim().length === 0) {
    if (required) {
      errors.push('Position/Prize is required (e.g., 1st Place, Winner, Runner Up).');
    } else if (position !== undefined) {
      errors.push('Position/Prize cannot be empty.');
    }
    return;
  }

  const posText = position.trim().toLowerCase();
  const hasPrizeKeyword = /\b(1st|2nd|3rd|first|second|third|winner|runner|rank|prize|place|gold|silver|bronze|medal|award|champion|finalist|merit|distinction|honorable)\b/i.test(posText);
  const isNonPrizeTerm = /\b(participation|participated|internship|intern|workshop|course|attended|attendance|completion)\b/i.test(posText);
  if (isNonPrizeTerm && !hasPrizeKeyword) {
    errors.push('Only prize or award achievements may be submitted (participation, internships, workshops, and courses are not eligible).');
  }
}

function validateCreateAchievement(body) {
  const errors = [];

  if (!body.title || typeof body.title !== 'string' || body.title.trim().length === 0) {
    errors.push('Event title/name is required.');
  }

  const categoryId = resolveCategoryId(body.category_id || body.category);
  if (!categoryId) {
    errors.push('A valid category is required (1: Technical, 2: Sports, 3: Cultural, 4: Academic, 5: Other).');
  }

  const normalizedLevel = normalizeLevel(body.level);
  if (!normalizedLevel) {
    errors.push(`Level must be one of: ${VALID_LEVELS.join(', ')}.`);
  }

  validatePrizePosition(body.position, errors, { required: true });

  if (!body.achievement_date || isNaN(Date.parse(body.achievement_date))) {
    errors.push('Valid achievement date (YYYY-MM-DD) is required.');
  }

  if (!body.certificate_file_id && !body.certificate_url) {
    errors.push('Certificate reference or file is mandatory.');
  }

  return { errors, categoryId, normalizedLevel };
}

function validateUpdateAchievement(body = {}) {
  const errors = [];
  const illegalFields = [];

  for (const field of Object.keys(body)) {
    if (PROTECTED_FIELDS.includes(field)) {
      illegalFields.push(field);
    }
  }

  if (illegalFields.length > 0) {
    errors.push(`Modification of protected fields is prohibited: [${illegalFields.join(', ')}].`);
  }

  if (body.title !== undefined && (typeof body.title !== 'string' || body.title.trim().length === 0)) {
    errors.push('Event title/name cannot be empty.');
  }

  if (body.category !== undefined && !resolveCategoryId(body.category)) {
    errors.push('A valid category is required (1: Technical, 2: Sports, 3: Cultural, 4: Academic, 5: Other).');
  }

  if (body.level && !normalizeLevel(body.level)) {
    errors.push(`Level must be one of: ${VALID_LEVELS.join(', ')}.`);
  }

  if (body.position !== undefined) {
    validatePrizePosition(body.position, errors, { required: false });
  }

  if (body.achievement_date !== undefined && body.achievement_date !== null && isNaN(Date.parse(body.achievement_date))) {
    errors.push('Valid achievement date (YYYY-MM-DD) is required.');
  }

  return errors;
}

module.exports = {
  validateCreateAchievement,
  validateUpdateAchievement,
  EDITABLE_FIELDS,
  PROTECTED_FIELDS,
};
