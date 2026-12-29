const db = require('../integrations/supabase/db');
const { ROLES, normalizeRole } = require('../constants/roles');
const { CATEGORIES, resolveCategoryId, resolveCoordinatorCategoryIds } = require('../constants/categories');
const { STATUS } = require('../constants/status');
const { normalizeLevel } = require('../constants/levels');
const { isDemoAccount, buildUsersScopeMap, resolveRecordDemoScope, sanitizeDemoUserDisplay } = require('../utils/demoScope');
const { resolveEffectiveAchievementYear, matchesAchievementYearFilter } = require('./achievementService');

const reportService = {
  async getDashboardMetrics(user, filters = {}) {
    const queryFilters = {};
    const userRole = normalizeRole(user?.role);
    const actorIsDemo = isDemoAccount(user);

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
      const hodCatId = resolveCategoryId(filters.category_id || filters.category);
      if (hodCatId) queryFilters.category_id = hodCatId;
      if (filters.status && filters.status !== 'All') queryFilters.status = filters.status;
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
      if (filters.dept_id && Number.isFinite(Number(filters.dept_id))) {
        queryFilters.dept_id = Number(filters.dept_id);
      } else if (filters.department && String(filters.department).toLowerCase() !== 'all' && typeof db.getDepartments === 'function') {
        try {
          const depts = await db.getDepartments();
          const normTarget = String(filters.department).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
          const matched = (depts || []).find(
            (d) => String(d.dept_name || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === normTarget
          );
          if (matched?.dept_id) queryFilters.dept_id = Number(matched.dept_id);
        } catch {
          // ignore lookup failure
        }
      }
      if (filters.status && filters.status !== 'All') queryFilters.status = filters.status;
    } else if (userRole === ROLES.ADMIN) {
      // Admin may apply optional query filters across their demo/real scope
      if (filters.dept_id) queryFilters.dept_id = Number(filters.dept_id);
      const adminCatId = resolveCategoryId(filters.category_id || filters.category);
      if (adminCatId) queryFilters.category_id = adminCatId;
      if (filters.status && filters.status !== 'All') queryFilters.status = filters.status;
      if (filters.student_id) queryFilters.student_id = Number(filters.student_id);
    } else {
      throw Object.assign(
        new Error('Access denied: Unrecognized or unauthorized role.'),
        { statusCode: 403 }
      );
    }

    const rawYear = filters.achievement_year !== undefined ? filters.achievement_year : filters.year;
    const requestedYear =
      rawYear !== undefined && rawYear !== null && String(rawYear).trim() !== '' && String(rawYear).trim().toLowerCase() !== 'all'
        ? String(rawYear).trim()
        : null;

    let achievements = await db.getAchievements(queryFilters);
    let usersScopeMap = new Map();
    if (typeof db.getUsers === 'function') {
      try {
        const allUsers = await db.getUsers();
        usersScopeMap = buildUsersScopeMap(allUsers);
      } catch {
        // Leave map empty so missing metadata fails closed on HOD
      }
    }

    if (Array.isArray(achievements)) {
      achievements = achievements.filter((a) => resolveRecordDemoScope(a, usersScopeMap) === actorIsDemo);
    }

    if (userRole === ROLES.HOD && Array.isArray(achievements)) {
      const targetDeptId = Number(user.dept_id);
      achievements = achievements.filter((a) => {
        const ownerDeptId = a.dept_id ?? a.student_dept_id ?? usersScopeMap.get(Number(a.student_id))?.dept_id ?? null;
        return ownerDeptId != null && Number(ownerDeptId) === targetDeptId;
      });
    }

    if (filters.level && String(filters.level).trim() !== '' && String(filters.level).toLowerCase() !== 'all' && Array.isArray(achievements)) {
      const targetLevel = normalizeLevel(filters.level) || String(filters.level).trim();
      achievements = achievements.filter((a) => String(a.level || '').toLowerCase() === targetLevel.toLowerCase());
    }

    if (filters.type && String(filters.type).trim() !== '' && String(filters.type).toLowerCase() !== 'all' && Array.isArray(achievements)) {
      const targetType = String(filters.type).trim().toLowerCase();
      achievements = achievements.filter((a) => {
        const achType = (a.type || (a.team_id ? 'Team' : 'Individual')).toLowerCase();
        return achType === targetType;
      });
    }

    if (requestedYear && Array.isArray(achievements)) {
      achievements = achievements.filter((a) => matchesAchievementYearFilter(a, requestedYear));
    }

    const byYear = {};
    for (const a of achievements) {
      const effectiveYr = resolveEffectiveAchievementYear(a);
      const yearKey = effectiveYr !== null && effectiveYr !== undefined
        ? String(effectiveYr)
        : 'Unknown';
      byYear[yearKey] = (byYear[yearKey] || 0) + 1;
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
      byYear,
    };

    return metrics;
  },

  async logReportExport({ reportType, format, filtersApplied, recordCount }, user) {
    const baseFilters = filtersApplied && typeof filtersApplied === 'object' ? { ...filtersApplied } : {};
    const resolvedCount =
      recordCount !== undefined && recordCount !== null && !Number.isNaN(Number(recordCount))
        ? Number(recordCount)
        : (baseFilters.record_count !== undefined ? Number(baseFilters.record_count) : undefined);

    if (resolvedCount !== undefined) {
      baseFilters.record_count = resolvedCount;
    }

    const saved = await db.logReport({
      generatedBy: user.user_id,
      reportType: reportType || 'ACHIEVEMENT_REPORT',
      format: format || reportType || 'ACHIEVEMENT_REPORT',
      filtersApplied: baseFilters,
      is_demo: isDemoAccount(user),
    });
    if (!saved) return null;
    const displayUser = sanitizeDemoUserDisplay(user);
    return {
      ...saved,
      record_count: saved.record_count ?? saved.filters_used?.record_count ?? resolvedCount ?? null,
      faculty_name: saved.faculty_name || displayUser.name || `User #${user.user_id}`,
    };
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
    const actorIsDemo = isDemoAccount(user);

    const usersMap = new Map();
    const usersObjMap = new Map();
    let usersScopeMap = new Map();
    if (typeof db.getUsers === 'function') {
      try {
        const users = await db.getUsers();
        usersScopeMap = buildUsersScopeMap(users);
        if (Array.isArray(users)) {
          users.forEach((u) => {
            if (u?.user_id != null) {
              usersObjMap.set(Number(u.user_id), u);
              usersMap.set(Number(u.user_id), sanitizeDemoUserDisplay(u).name || '');
            }
          });
        }
      } catch {
        // Ignore lookup error and use fallback label
      }
    }

    // Isolate demo and real logs across all staff roles (including Admin)
    const envScopedLogs = (logs || []).filter(
      (log) => resolveRecordDemoScope(log, usersScopeMap) === actorIsDemo
    );

    // Non-admin staff see only their own exported report logs
    const scopedLogs = (userRole === ROLES.HOD || userRole === ROLES.COORDINATOR)
      ? envScopedLogs.filter(log => Number(log.generated_by) === Number(user.user_id))
      : envScopedLogs;

    return scopedLogs.map((log) => {
      const logIsDemo = actorIsDemo || resolveRecordDemoScope(log, usersScopeMap);
      const rawCreator = usersObjMap.get(Number(log.generated_by));
      const cleanActorName = sanitizeDemoUserDisplay(user)?.name;
      const resolvedFacultyName =
        (log.faculty_name ? (logIsDemo ? sanitizeDemoUserDisplay({ name: log.faculty_name, is_demo: true }).name : log.faculty_name) : null) ||
        (rawCreator ? sanitizeDemoUserDisplay(rawCreator).name : null) ||
        usersMap.get(Number(log.generated_by)) ||
        (Number(log.generated_by) === Number(user?.user_id) ? cleanActorName : null) ||
        `Staff #${log.generated_by}`;

      return {
        ...log,
        record_count: log.record_count ?? log.filters_used?.record_count ?? null,
        faculty_name: resolvedFacultyName,
      };
    });
  },
};

module.exports = reportService;
