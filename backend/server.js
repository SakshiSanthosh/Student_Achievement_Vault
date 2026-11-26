'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { errorHandler } = require('./src/middleware/errorHandler');
const logger = require('./src/utils/logger');
const { successResponse } = require('./src/utils/response');
const env = require('./src/config/env');

// ─────────────────────────────────────────────
//  App bootstrap
// ─────────────────────────────────────────────
const app = express();

// Security headers
app.use(helmet());

// CORS — allow frontend origin
const allowedOrigins = [
  env.FRONTEND_URL || 'http://localhost:3000',
  'http://localhost:3000',
  'http://localhost:5173', // Vite default
];
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin '${origin}' not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Request logging
app.use(morgan('dev'));

// Body parsing
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// ─────────────────────────────────────────────
//  Health check (unauthenticated)
// ─────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  successResponse(res, {
    status: 'ok',
    service: 'Student Achievement Vault API',
    version: '3.2.0',
    timestamp: new Date().toISOString(),
  });
});

// ─────────────────────────────────────────────
//  API v1 routes
// ─────────────────────────────────────────────
const apiRoutes = require('./src/routes');
app.use('/api/v1', apiRoutes);

// 404 fallback
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
});

// Global error handler (must be last)
app.use(errorHandler);

// ─────────────────────────────────────────────
//  Server
// ─────────────────────────────────────────────
const PORT = env.PORT || 5000;
let server;
if (process.env.NODE_ENV !== 'test') {
  server = app.listen(PORT, () => {
    logger.info(`SAV backend listening on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  });
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down gracefully');
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
});

module.exports = app; // for tests
