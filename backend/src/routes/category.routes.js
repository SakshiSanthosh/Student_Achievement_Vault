'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/categoryController');
const { authenticate } = require('../middleware/auth');

// GET /api/v1/categories — public list
router.get('/', ctrl.getCategories);

module.exports = router;
