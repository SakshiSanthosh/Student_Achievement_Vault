'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/departmentController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

// GET /api/v1/departments — public list
router.get('/', ctrl.getDepartments);

// Admin department management
router.post('/', authenticate, requireActiveUser(), requireRole([ROLES.ADMIN]), ctrl.createDepartment);
router.put('/:id', authenticate, requireActiveUser(), requireRole([ROLES.ADMIN]), ctrl.updateDepartment);

module.exports = router;
