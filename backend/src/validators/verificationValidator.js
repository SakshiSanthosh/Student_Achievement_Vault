function validateVerificationDecision(body) {
  const errors = [];

  if (!body.decision || !['Verified', 'Rejected'].includes(body.decision)) {
    errors.push('Decision must be either "Verified" or "Rejected".');
  }

  if (body.decision === 'Rejected') {
    if (!body.remarks || typeof body.remarks !== 'string' || body.remarks.trim().length === 0) {
      errors.push('Coordinator remarks are MANDATORY when rejecting an achievement so the student knows what to correct.');
    }
  }

  return errors;
}

module.exports = {
  validateVerificationDecision,
};
