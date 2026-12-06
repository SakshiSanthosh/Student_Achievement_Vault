'use strict';

const db = require('../integrations/supabase/db');
const { successResponse, errorResponse } = require('../utils/response');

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

  /**
   * POST /api/v1/departments (Admin only)
   */
  async createDepartment(req, res, next) {
    try {
      const name = (req.body.dept_name || req.body.name || '').trim();
      if (!name) return errorResponse(res, 'Department name is required.', 400);
      const created = await db.createDepartment(name);
      successResponse(res, created, 'Department created successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/v1/departments/:id (Admin only)
   */
  async updateDepartment(req, res, next) {
    try {
      const deptId = Number(req.params.id);
      if (!deptId || isNaN(deptId)) return errorResponse(res, 'Invalid department ID.', 400);
      const name = (req.body.dept_name || req.body.name || '').trim();
      if (!name) return errorResponse(res, 'Department name is required.', 400);
      const updated = await db.updateDepartment(deptId, name);
      if (!updated) return errorResponse(res, 'Department not found.', 404);
      successResponse(res, updated, 'Department updated successfully.');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = departmentController;
