'use strict';

const { Router } = require('express');
const router = Router();
const ctrl = require('../controllers/fileController');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireActiveUser } = require('../middleware/roleGuard');
const { upload } = require('../middleware/upload');
const { ROLES } = require('../constants/roles');

router.use(authenticate, requireActiveUser());

// POST /api/v1/files/certificate   — Student uploads their certificate
router.post('/certificate',
  requireRole([ROLES.STUDENT, ROLES.ADMIN]),
  upload.single('file'),
  ctrl.uploadCertificate
);

// POST /api/v1/files/event-photo    — Student/Admin uploads event/stage photo
router.post('/event-photo',
  requireRole([ROLES.STUDENT, ROLES.ADMIN]),
  upload.single('file'),
  ctrl.uploadEventPhoto
);

// POST /api/v1/files/photo         — Any authenticated user uploads profile photo
router.post('/photo',
  upload.single('file'),
  ctrl.uploadPhoto
);

// POST /api/v1/files/poster/:posterId — Coordinator/Admin uploads poster image
router.post('/poster/:posterId',
  requireRole([ROLES.COORDINATOR, ROLES.ADMIN]),
  upload.single('file'),
  ctrl.uploadPoster
);

// GET  /api/v1/files/metadata/:fileId
router.get('/metadata/:fileId(*)', ctrl.getFileMetadata);

// GET  /api/v1/files/stream/:fileId
router.get('/stream/:fileId(*)', ctrl.streamFile);

module.exports = router;
