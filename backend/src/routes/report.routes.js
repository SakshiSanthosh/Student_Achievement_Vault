'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

const staff = [ROLES.ADMIN, ROLES.HOD, ROLES.COORDINATOR, ROLES.FACULTY];

router.use(authenticate, requireActiveUser());

// GET  /api/v1/reports/dashboard   — All roles (data is filtered by role inside service)
router.get('/dashboard', ctrl.getDashboardStats);

// GET  /api/v1/reports/logs        — Staff only
router.get('/logs',      requireRole(staff), ctrl.getReportLogs);

// POST /api/v1/reports/log         — Staff only
router.post('/log',      requireRole(staff), ctrl.logReport);

module.exports = router;
