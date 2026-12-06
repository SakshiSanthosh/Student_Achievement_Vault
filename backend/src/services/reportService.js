const db = require('../integrations/supabase/db');
const { ROLES } = require('../constants/roles');
const { CATEGORIES } = require('../constants/categories');
const { STATUS } = require('../constants/status');

const reportService = {
  async getDashboardMetrics(user, filters = {}) {
    const queryFilters = {};

    // Role-based scoping (strip untrusted query overrides per role)
    if (user.role === ROLES.STUDENT) {
      queryFilters.student_id = user.user_id;
    } else if (user.role === ROLES.HOD || user.role === ROLES.FACULTY) {
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      queryFilters.dept_id = user.dept_id;
      if (filters.category_id) queryFilters.category_id = Number(filters.category_id);
      if (filters.status) queryFilters.status = filters.status;
    } else if (user.role === ROLES.COORDINATOR) {
      const assignment = db.getCoordinatorCategory
        ? await db.getCoordinatorCategory(user.user_id)
        : null;
      if (!assignment) {
        throw Object.assign(
          new Error('Access denied: Coordinator has no assigned category.'),
          { statusCode: 403 }
        );
      }
      queryFilters.category_id = assignment.category_id;
      if (filters.status) queryFilters.status = filters.status;
    } else {
      // Admin may apply optional query filters across institution
      if (filters.dept_id) queryFilters.dept_id = Number(filters.dept_id);
      if (filters.category_id) queryFilters.category_id = Number(filters.category_id);
      if (filters.status) queryFilters.status = filters.status;
      if (filters.student_id) queryFilters.student_id = Number(filters.student_id);
    }

    const achievements = await db.getAchievements(queryFilters);

    const metrics = {
      total: achievements.length,
      byStatus: {
        pending: achievements.filter(a => a.status === STATUS.PENDING).length,
        verified: achievements.filter(a => a.status === STATUS.VERIFIED).length,
        rejected: achievements.filter(a => a.status === STATUS.REJECTED).length,
      },
      byCategory: {
        Technical: achievements.filter(a => a.category_id === 1).length,
        Sports: achievements.filter(a => a.category_id === 2).length,
        Cultural: achievements.filter(a => a.category_id === 3).length,
        Academic: achievements.filter(a => a.category_id === 4).length,
        Other: achievements.filter(a => a.category_id === 5).length,
      },
      byLevel: {
        College: achievements.filter(a => a.level === 'College').length,
        State: achievements.filter(a => a.level === 'State').length,
        National: achievements.filter(a => a.level === 'National').length,
        International: achievements.filter(a => a.level === 'International').length,
      },
    };

    return metrics;
  },

  async logReportExport({ reportType, format, filtersApplied }, user) {
    return await db.logReport({
      generatedBy: user.user_id,
      reportType: reportType || 'ACHIEVEMENT_REPORT',
      format: format || reportType || 'ACHIEVEMENT_REPORT',
      filtersApplied: filtersApplied || {},
    });
  },

  async getReportLogs(user) {
    if (user.role === ROLES.STUDENT) {
      throw Object.assign(
        new Error('Unauthorized: Students do not have access to institutional report logs.'),
        { statusCode: 403 }
      );
    }

    const logs = await db.getReportLogs();

    // HOD sees only their department's / own generated reports
    if (user.role === ROLES.HOD) {
      return logs.filter(log => log.generated_by === user.user_id);
    }

    return logs;
  },
};

module.exports = reportService;
