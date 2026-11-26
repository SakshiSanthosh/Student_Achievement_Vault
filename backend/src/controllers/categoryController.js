'use strict';

const db = require('../integrations/supabase/db');
const { successResponse } = require('../utils/response');

const categoryController = {
  /**
   * GET /api/v1/categories
   */
  async getCategories(req, res, next) {
    try {
      const data = await db.getCategories();
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = categoryController;
