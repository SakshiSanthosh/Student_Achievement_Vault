'use strict';

const { Router } = require('express');
const router = Router();

// All route modules
const authRoutes        = require('./auth.routes');
const userRoutes        = require('./user.routes');
const achievementRoutes = require('./achievement.routes');
const verificationRoutes= require('./verification.routes');
const teamRoutes        = require('./team.routes');
const posterRoutes      = require('./poster.routes');
const fileRoutes        = require('./file.routes');
const reportRoutes      = require('./report.routes');
const coordinatorRoutes    = require('./coordinator.routes');
const departmentRoutes     = require('./department.routes');
const categoryRoutes       = require('./category.routes');
const participationRoutes  = require('./participation.routes');

router.use('/auth',           authRoutes);
router.use('/users',          userRoutes);
router.use('/achievements',   achievementRoutes);
router.use('/participations', participationRoutes);
router.use('/verification',   verificationRoutes);
router.use('/teams',         teamRoutes);
router.use('/posters',       posterRoutes);
router.use('/files',         fileRoutes);
router.use('/reports',       reportRoutes);
router.use('/coordinator',   coordinatorRoutes);
router.use('/departments',   departmentRoutes);
router.use('/categories',    categoryRoutes);

module.exports = router;
