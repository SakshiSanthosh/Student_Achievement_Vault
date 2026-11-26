'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/departmentController');
const { authenticate } = require('../middleware/auth');

// GET /api/v1/departments — public list (must be logged in)
router.get('/', authenticate, ctrl.getDepartments);

module.exports = router;
