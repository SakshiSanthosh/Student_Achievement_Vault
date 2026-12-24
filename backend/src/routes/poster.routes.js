'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/posterController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { ROLES } = require('../constants/roles');

const coordinators = [ROLES.COORDINATOR, ROLES.ADMIN];

// All poster routes strictly require authentication + active user
// (Public / anonymous access to posters is disabled)
router.use(authenticate, requireActiveUser());

// GET /api/v1/posters/public/:id — Authenticated alias (enforces strict owner/role access)
router.get('/public/:id', ctrl.getPublicPosterById);

// GET  /api/v1/posters/templates
router.get('/templates', requireRole(coordinators), ctrl.getTemplates);

// POST /api/v1/posters/templates
router.post('/templates', requireRole(coordinators), ctrl.createTemplate);

// PUT  /api/v1/posters/templates/:templateId
router.put('/templates/:templateId', requireRole(coordinators), ctrl.updateTemplate);

// PATCH /api/v1/posters/templates/:templateId/toggle
router.patch('/templates/:templateId/toggle', requireRole(coordinators), ctrl.toggleTemplateStatus);

// DELETE /api/v1/posters/templates/:templateId
router.delete('/templates/:templateId', requireRole(coordinators), ctrl.deleteTemplate);

// GET  /api/v1/posters
router.get('/',          ctrl.getPosters);

// POST /api/v1/posters            — Coordinator / Admin
router.post('/',         requireRole(coordinators), ctrl.savePoster);

// GET  /api/v1/posters/:id
router.get('/:id',       ctrl.getPosterById);

// PUT  /api/v1/posters/:id        — edit poster
router.put('/:id',       requireRole(coordinators), ctrl.savePoster);

// PUT  /api/v1/posters/:id/publish — publish / unpublish
router.put('/:id/publish', requireRole(coordinators), ctrl.publishPoster);

// POST /api/v1/posters/:id/email   — dispatch poster announcement email
router.post('/:id/email',   requireRole(coordinators), ctrl.sendPosterEmail);

// DELETE /api/v1/posters/:id       — delete poster
router.delete('/:id',    requireRole(coordinators), ctrl.deletePoster);

module.exports = router;
