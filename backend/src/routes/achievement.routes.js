'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/achievementController');
const { authenticate } = require('../middleware/auth');
const { requireActiveUser } = require('../middleware/roleGuard');

// All achievement routes require authentication + active account
router.use(authenticate, requireActiveUser());

// GET  /api/v1/achievements
router.get('/',             ctrl.getAchievements);

// POST /api/v1/achievements
router.post('/',            ctrl.createAchievement);

// GET  /api/v1/achievements/:id
router.get('/:id',          ctrl.getAchievementById);

// PUT  /api/v1/achievements/:id  — update pending achievement
router.put('/:id',          ctrl.updatePending);

// POST /api/v1/achievements/:id/resubmit  — resubmit rejected achievement
router.post('/:id/resubmit', ctrl.resubmit);

module.exports = router;
