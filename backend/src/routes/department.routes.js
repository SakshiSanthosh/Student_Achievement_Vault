'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/departmentController');
const { authenticate } = require('../middleware/auth');

// GET /api/v1/departments — public list
router.get('/', ctrl.getDepartments);

module.exports = router;
