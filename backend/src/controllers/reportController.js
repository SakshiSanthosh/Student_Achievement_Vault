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
      const { report_type, reportType, format, filters_applied, filtersApplied, filters_used, record_count } = req.body;
      const data = await reportService.logReportExport(
        {
          reportType: report_type || reportType || format,
          format: format || report_type || reportType,
          filtersApplied: filters_used || filters_applied || filtersApplied || {},
          recordCount: record_count,
        },
        req.user
      );
      successResponse(res, data, 'Report export logged successfully.', 201);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = reportController;
