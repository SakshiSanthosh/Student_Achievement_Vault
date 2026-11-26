'use strict';

const reportService = require('../services/reportService');
const { successResponse, errorResponse } = require('../utils/response');

const reportController = {
  /**
   * GET /api/v1/reports/dashboard
   */
  async getDashboardStats(req, res, next) {
    try {
      const data = await reportService.getDashboardMetrics(req.user, req.query);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/reports/logs
   */
  async getReportLogs(req, res, next) {
    try {
      const data = await reportService.getReportLogs(req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/reports/log
   * Body: { report_type, filters_applied }
   */
  async logReport(req, res, next) {
    try {
      const { report_type, filters_applied } = req.body;
      const data = await reportService.logReportExport(
        { reportType: report_type, filtersApplied: filters_applied || {} },
        req.user
      );
      successResponse(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = reportController;
