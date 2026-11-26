'use strict';

const db = require('../integrations/supabase/db');
const { successResponse } = require('../utils/response');

const departmentController = {
  /**
   * GET /api/v1/departments
   */
  async getDepartments(req, res, next) {
    try {
      const data = await db.getDepartments();
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = departmentController;
