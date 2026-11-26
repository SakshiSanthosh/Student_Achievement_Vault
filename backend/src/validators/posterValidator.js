function validateSavePoster(body) {
  const errors = [];

  if (!body.achievement_id && !body.template_id) {
    errors.push('achievement_id and template_id are required.');
  }

  if (body.edit_data && typeof body.edit_data !== 'object') {
    errors.push('edit_data must be a valid JSON object.');
  }

  return errors;
}

module.exports = {
  validateSavePoster,
};
