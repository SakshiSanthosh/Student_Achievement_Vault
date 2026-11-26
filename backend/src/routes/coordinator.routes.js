'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/coordinatorController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

router.use(authenticate, requireActiveUser());

// GET  /api/v1/coordinator/eligible-users     — Admin only: list active eligible users
router.get('/eligible-users',
  requireRole([ROLES.ADMIN]),
  ctrl.getEligibleUsers
);

// GET  /api/v1/coordinator/categories        — Coordinator: own assignment; Admin: all
router.get('/categories',
  requireRole([ROLES.COORDINATOR, ROLES.ADMIN]),
  ctrl.getCategories
);

// POST /api/v1/coordinator/categories        — Admin only: assign/reassign category
router.post('/categories',
  requireRole([ROLES.ADMIN]),
  ctrl.assignCategory
);

// DELETE /api/v1/coordinator/categories/:categoryId — Admin only: remove assignment
router.delete('/categories/:categoryId',
  requireRole([ROLES.ADMIN]),
  ctrl.removeAssignment
);

module.exports = router;
