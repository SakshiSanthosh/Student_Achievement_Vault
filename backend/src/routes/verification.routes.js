'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/verificationController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

const verifiers = [ROLES.COORDINATOR, ROLES.ADMIN];

router.use(authenticate, requireActiveUser());

// GET  /api/v1/verification/pending    — Coordinator / Admin
router.get('/pending',                        requireRole(verifiers), ctrl.getPendingVerifications);

// POST /api/v1/verification/:achievementId/decide
router.post('/:achievementId/decide',         requireRole(verifiers), ctrl.recordDecision);

// GET  /api/v1/verification/:achievementId/history
router.get('/:achievementId/history',         ctrl.getVerificationHistory);

module.exports = router;
