'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/participationController');
const { authenticate } = require('../middleware/auth');
const { requireActiveUser, requireRole } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

router.use(authenticate, requireActiveUser(), requireRole([ROLES.STUDENT]));

// GET    /api/v1/participations
router.get('/', ctrl.getMyParticipations);

// POST   /api/v1/participations
router.post('/', ctrl.createParticipation);

// GET    /api/v1/participations/:id
router.get('/:id', ctrl.getParticipationById);

// PUT    /api/v1/participations/:id
router.put('/:id', ctrl.updateParticipation);

// DELETE /api/v1/participations/:id
router.delete('/:id', ctrl.deleteParticipation);

module.exports = router;
