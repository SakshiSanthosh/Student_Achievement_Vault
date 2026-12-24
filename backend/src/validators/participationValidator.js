'use strict';

const { resolveCategoryId } = require('../constants/categories');
const { normalizeLevel } = require('../constants/levels');

const VALID_PARTICIPATION_TYPES = ['Individual', 'Team'];

const EDITABLE_PARTICIPATION_FIELDS = [
  'event_name',
  'category_id',
  'organizer_name',
  'event_date',
  'level',
  'participation_type',
  'team_name',
  'place',
  'description',
  'certificate_file_id',
];

const FORBIDDEN_PARTICIPATION_FIELDS = [
  'participation_id',
  'student_id',
  'team_id',
  'created_at',
  'updated_at',
  'status',
  'verified_by',
  'verified_at',
];

function isValidIsoDate(val) {
  if (!val || typeof val !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return false;
  const parsed = new Date(`${val.trim()}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

function validateCreateParticipation(body = {}) {
  const errors = [];

  if (!body.event_name || typeof body.event_name !== 'string' || !body.event_name.trim()) {
    errors.push('Event / competition name is required.');
  } else if (body.event_name.trim().length > 200) {
    errors.push('Event name cannot exceed 200 characters.');
  }

  if (!body.organizer_name || typeof body.organizer_name !== 'string' || !body.organizer_name.trim()) {
    errors.push('Institution / organizer name is required.');
  } else if (body.organizer_name.trim().length > 200) {
    errors.push('Organizer name cannot exceed 200 characters.');
  }

  const categoryId = resolveCategoryId(body.category_id || body.category);
  if (!categoryId) {
    errors.push('Valid category (Technical, Sports, Cultural, Academic, Other) is required.');
  }

  if (!isValidIsoDate(body.event_date)) {
    errors.push('A valid event date (YYYY-MM-DD) is required.');
  }

  if (body.level !== undefined && body.level !== null && body.level !== '' && !normalizeLevel(body.level)) {
    errors.push('Valid event level (College, State, National, International) is required.');
  }

  if (
    body.participation_type !== undefined &&
    !VALID_PARTICIPATION_TYPES.includes(String(body.participation_type))
  ) {
    errors.push('participation_type must be Individual or Team.');
  }

  const certRef = body.certificate_file_id || body.certificate_url || '';
  if (!certRef || !String(certRef).trim()) {
    errors.push('Participation certificate upload is required.');
  }

  if (body.place && String(body.place).trim().length > 150) {
    errors.push('Location / venue cannot exceed 150 characters.');
  }

  if (body.description && String(body.description).trim().length > 1500) {
    errors.push('Notes / description cannot exceed 1500 characters.');
  }

  return { errors, categoryId };
}

function validateUpdateParticipation(body = {}) {
  const errors = [];

  for (const field of FORBIDDEN_PARTICIPATION_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      errors.push(`Field "${field}" cannot be modified.`);
    }
  }

  if (body.event_name !== undefined && (!String(body.event_name).trim() || String(body.event_name).trim().length > 200)) {
    errors.push('Event name must be between 1 and 200 characters.');
  }

  if (body.organizer_name !== undefined && (!String(body.organizer_name).trim() || String(body.organizer_name).trim().length > 200)) {
    errors.push('Organizer name must be between 1 and 200 characters.');
  }

  if ((body.category_id !== undefined || body.category !== undefined) && !resolveCategoryId(body.category_id || body.category)) {
    errors.push('Valid category (Technical, Sports, Cultural, Academic, Other) is required.');
  }

  if (body.event_date !== undefined && !isValidIsoDate(body.event_date)) {
    errors.push('event_date must be a valid YYYY-MM-DD date.');
  }

  if (body.level !== undefined && !normalizeLevel(body.level)) {
    errors.push('level must be College, State, National, or International.');
  }

  if (body.participation_type !== undefined && !VALID_PARTICIPATION_TYPES.includes(String(body.participation_type))) {
    errors.push('participation_type must be Individual or Team.');
  }

  if (body.certificate_file_id !== undefined && !String(body.certificate_file_id).trim()) {
    errors.push('certificate_file_id cannot be empty.');
  }

  if (body.place !== undefined && body.place !== null && String(body.place).trim().length > 150) {
    errors.push('Location / venue cannot exceed 150 characters.');
  }

  if (body.description !== undefined && body.description !== null && String(body.description).trim().length > 1500) {
    errors.push('Notes / description cannot exceed 1500 characters.');
  }

  return errors;
}

module.exports = {
  VALID_PARTICIPATION_TYPES,
  EDITABLE_PARTICIPATION_FIELDS,
  FORBIDDEN_PARTICIPATION_FIELDS,
  validateCreateParticipation,
  validateUpdateParticipation,
};
