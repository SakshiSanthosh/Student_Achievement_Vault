const USN_PATTERN = /^4MW\d{2}[A-Z]{2}\d{3}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLogin(body) {
  const errors = [];
  if (!body.email || !EMAIL_PATTERN.test(body.email.trim())) {
    errors.push('A valid email address is required.');
  }
  if (!body.password || typeof body.password !== 'string' || body.password.length === 0) {
    errors.push('Password is required.');
  }
  return errors;
}

function validateRegister(body) {
  const errors = [];
  if (!body.name || body.name.trim().length < 2) {
    errors.push('Full name must be at least 2 characters.');
  }
  if (!body.email || !EMAIL_PATTERN.test(body.email.trim())) {
    errors.push('A valid institutional email address is required.');
  }
  if (!body.password || body.password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  if (!body.usn || !USN_PATTERN.test(body.usn.trim())) {
    errors.push('Valid SMVITM USN is required (e.g., 4MW24AD055).');
  }
  if (!body.photo_file_id && !body.photo_url) {
    errors.push('MANDATORY: Profile photo reference is required.');
  }
  if (body.dept_id !== undefined && body.dept_id !== null && body.dept_id !== '') {
    const deptIdNum = Number(body.dept_id);
    if (!Number.isInteger(deptIdNum) || deptIdNum <= 0) {
      errors.push('A valid academic department is required.');
    }
  }
  if (body.year_of_study !== undefined && body.year_of_study !== null && body.year_of_study !== '') {
    const yearNum = Number(body.year_of_study);
    if (!Number.isInteger(yearNum) || yearNum < 1 || yearNum > 4) {
      errors.push('Year of study must be between 1 and 4.');
    }
  }
  return errors;
}

module.exports = {
  validateLogin,
  validateRegister,
  USN_PATTERN,
  EMAIL_PATTERN,
};
