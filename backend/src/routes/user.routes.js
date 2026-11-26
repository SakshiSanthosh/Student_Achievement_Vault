'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

const adminOnly    = [ROLES.ADMIN];
const staffOrAdmin = [ROLES.ADMIN, ROLES.HOD, ROLES.COORDINATOR, ROLES.FACULTY];

// GET  /api/v1/users          — Authenticated users (Students scoped to active Students for team lookup; staff/admin see all)
router.get('/',        authenticate, ctrl.getUsers);

// GET  /api/v1/users/:id
router.get('/:id',     authenticate, ctrl.getUserById);

// POST /api/v1/users          — Admin only
router.post('/',       authenticate, requireRole(adminOnly), ctrl.createUser);

// PUT  /api/v1/users/:id      — Admin only
router.put('/:id',     authenticate, requireRole(adminOnly), ctrl.updateUser);

// PATCH /api/v1/users/:id/status — Admin only
router.patch('/:id/status', authenticate, requireRole(adminOnly), ctrl.toggleStatus);

// PATCH /api/v1/users/:id/reset-password — Admin only
router.patch('/:id/reset-password', authenticate, requireRole(adminOnly), ctrl.adminResetPassword);

module.exports = router;
