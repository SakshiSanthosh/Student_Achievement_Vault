const db = require('../integrations/supabase/db');
const { ROLES, normalizeRole } = require('../constants/roles');
const { CATEGORIES, resolveCoordinatorCategoryIds } = require('../constants/categories');
const { STATUS } = require('../constants/status');

const reportService = {
  async getDashboardMetrics(user, filters = {}) {
    const queryFilters = {};
    const userRole = normalizeRole(user?.role);

    // Role-based scoping (strip untrusted query overrides per role)
    if (userRole === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    } else if (userRole === ROLES.STUDENT) {
      queryFilters.student_id = user.user_id;
    } else if (userRole === ROLES.HOD) {
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      queryFilters.dept_id = Number(user.dept_id);
      if (filters.category_id) queryFilters.category_id = Number(filters.category_id);
      if (filters.status) queryFilters.status = filters.status;
    } else if (userRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (assignedCatIds.length === 0) {
        throw Object.assign(
          new Error('Access denied: Coordinator has no assigned category.'),
          { statusCode: 403 }
        );
      }
      if (assignedCatIds.length === 1) {
        queryFilters.category_id = assignedCatIds[0];
      } else {
        queryFilters.category_ids = assignedCatIds;
      }
      if (filters.status) queryFilters.status = filters.status;
    } else if (userRole === ROLES.ADMIN) {
      // Admin may apply optional query filters across institution
      if (filters.dept_id) queryFilters.dept_id = Number(filters.dept_id);
      if (filters.category_id) queryFilters.category_id = Number(filters.category_id);
      if (filters.status) queryFilters.status = filters.status;
      if (filters.student_id) queryFilters.student_id = Number(filters.student_id);
    } else {
      throw Object.assign(
        new Error('Access denied: Unrecognized or unauthorized role.'),
        { statusCode: 403 }
      );
    }

    let achievements = await db.getAchievements(queryFilters);
    if (userRole === ROLES.HOD && Array.isArray(achievements)) {
      const targetDeptId = Number(user.dept_id);
      achievements = achievements.filter((a) => {
        const ownerDeptId = a.dept_id ?? a.student_dept_id;
        return ownerDeptId == null || Number(ownerDeptId) === targetDeptId;
      });
    }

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
    const userRole = normalizeRole(user?.role);
    if (userRole === ROLES.STUDENT || userRole === ROLES.FACULTY || (userRole !== ROLES.HOD && userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN)) {
      throw Object.assign(
        new Error('Unauthorized: You do not have access to institutional report logs.'),
        { statusCode: 403 }
      );
    }

    const logs = await db.getReportLogs();

    // Non-admin staff see only their own exported report logs
    if (userRole === ROLES.HOD || userRole === ROLES.COORDINATOR) {
      return logs.filter(log => Number(log.generated_by) === Number(user.user_id));
    }

    return logs;
  },
};

module.exports = reportService;
