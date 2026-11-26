function validateCreateTeam(body) {
  const errors = [];

  if (!body.team_name || typeof body.team_name !== 'string' || body.team_name.trim().length === 0) {
    errors.push('Team name is required.');
  }

  if (body.member_ids && !Array.isArray(body.member_ids)) {
    errors.push('member_ids must be an array of student user IDs.');
  }

  return errors;
}

module.exports = {
  validateCreateTeam,
};
