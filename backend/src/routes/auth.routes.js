'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

// POST /api/v1/auth/login
router.post('/login', ctrl.login);

// POST /api/v1/auth/register
router.post('/register', ctrl.register);

// POST /api/v1/auth/resend-confirmation — public, resends verification email
router.post('/resend-confirmation', ctrl.resendConfirmation);

// POST /api/v1/auth/forgot-password  — public, sends reset email
router.post('/forgot-password', ctrl.forgotPassword);

// POST /api/v1/auth/claim  — link auth identity to existing student record
router.post('/claim', authenticate, ctrl.claimAccount);

// GET /api/v1/auth/profile
router.get('/profile', authenticate, ctrl.getProfile);

// POST /api/v1/auth/change-password  — authenticated user changes own password
router.post('/change-password', authenticate, ctrl.changePassword);

// POST /api/v1/auth/logout
router.post('/logout', authenticate, ctrl.logout);

module.exports = router;
