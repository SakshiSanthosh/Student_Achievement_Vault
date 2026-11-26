'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/teamController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

const students = [ROLES.STUDENT, ROLES.ADMIN];

router.use(authenticate, requireActiveUser());

// POST /api/v1/teams              — Student / Admin create team
router.post('/',             requireRole(students), ctrl.createTeam);

// GET  /api/v1/teams/my           — Student: my teams
router.get('/my',            ctrl.getMyTeams);

// GET  /api/v1/teams/:id          — Team details
router.get('/:id',           ctrl.getTeamDetails);

module.exports = router;
