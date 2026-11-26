const db = require('../integrations/supabase/db');
const { ROLES } = require('../constants/roles');
const { CATEGORIES } = require('../constants/categories');
const { STATUS } = require('../constants/status');

const reportService = {
  async getDashboardMetrics(user, filters = {}) {
    const queryFilters = { ...filters };

    // Role-based scoping
    if (user.role === ROLES.STUDENT) {
      queryFilters.student_id = user.user_id;
    } else if (user.role === ROLES.HOD) {
      // HOD metrics scoped to department if assigned
      if (user.dept_id) {
        queryFilters.dept_id = user.dept_id;
      }
    } else if (user.role === ROLES.COORDINATOR) {
      const assignment = await db.getCoordinatorCategory(user.user_id);
      if (assignment) {
        queryFilters.category_id = assignment.category_id;
      }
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

  async logReportExport({ reportType, filtersApplied }, user) {
    return await db.logReport({
      generatedBy: user.user_id,
      reportType: reportType || 'ACHIEVEMENT_REPORT',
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
