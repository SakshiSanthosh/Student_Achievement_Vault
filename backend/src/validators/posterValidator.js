function validateSavePoster(body = {}) {
  const errors = [];

  const hasLinkedAchievements =
    Boolean(body.achievement_id) ||
    (Array.isArray(body.achievement_ids) && body.achievement_ids.length > 0);

  if (!body.poster_id && !hasLinkedAchievements && !body.template_id) {
    errors.push('achievement_id (or achievement_ids) and template_id are required.');
  }

  if (body.achievement_ids !== undefined && !Array.isArray(body.achievement_ids)) {
    errors.push('achievement_ids must be an array of achievement IDs.');
  }

  if (body.edit_data !== undefined && (typeof body.edit_data !== 'object' || body.edit_data === null || Array.isArray(body.edit_data))) {
    errors.push('edit_data must be a valid JSON object.');
  }

  return errors;
}

module.exports = {
  validateSavePoster,
};
