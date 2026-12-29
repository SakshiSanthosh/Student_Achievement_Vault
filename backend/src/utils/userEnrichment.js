'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const logger = require('./logger');
const { isDemoAccount, sanitizeDemoUserDisplay } = require('./demoScope');

/**
 * Builds a dept_id -> dept_name lookup map from public.departments.
 * Returns an empty Map if departments lookup is unavailable (e.g., partial unit-test mocks).
 */
async function buildDepartmentsMap() {
  if (typeof db?.getDepartments !== 'function') {
    return new Map();
  }
  try {
    const departments = await db.getDepartments();
    const map = new Map();
    if (Array.isArray(departments)) {
      for (const d of departments) {
        if (d && d.dept_id != null && d.dept_name) {
          map.set(Number(d.dept_id), d.dept_name);
        }
      }
    }
    return map;
  } catch (err) {
    logger.warn(`Failed to fetch departments lookup: ${err.message}`);
    return new Map();
  }
}

/**
 * Attaches resolved signed photo_url and database department name (dept_name & department)
 * onto a user record without altering authorization or photo storage behavior.
 */
async function enrichUserProfile(user, { departmentsMap = null } = {}) {
  if (!user) return user;

  let resolvedPhotoUrl = null;
  if (user.photo_file_id && storageService?.resolveAccessibleUrl) {
    try {
      resolvedPhotoUrl = await storageService.resolveAccessibleUrl(user.photo_file_id, 3600);
    } catch (err) {
      logger.warn(`Failed to resolve photo URL for user ${user.user_id}: ${err.message}`);
    }
  }

  let resolvedDeptName = user.department || user.dept_name || user.departments?.dept_name || null;
  if (!resolvedDeptName && user.dept_id != null) {
    const map = departmentsMap || await buildDepartmentsMap();
    resolvedDeptName = map.get(Number(user.dept_id)) || null;
  }

  const { departments: _nestedDept, ...rawCleanUser } = user;
  const userIsDemo = isDemoAccount(rawCleanUser);
  const cleanUser = sanitizeDemoUserDisplay({
    ...rawCleanUser,
    is_demo: userIsDemo,
  });
  return {
    ...cleanUser,
    is_demo: userIsDemo,
    dept_name: resolvedDeptName,
    department: resolvedDeptName,
    photo_url: resolvedPhotoUrl || cleanUser.photo_url || null,
  };
}

/**
 * Enriches an array of users while fetching the departments table at most once.
 */
async function enrichUsersList(users = []) {
  if (!Array.isArray(users) || users.length === 0) return [];
  const needsDeptLookup = users.some(
    (u) => u && !u.department && !u.dept_name && !u.departments?.dept_name && u.dept_id != null
  );
  const departmentsMap = needsDeptLookup ? await buildDepartmentsMap() : null;
  return await Promise.all(users.map((u) => enrichUserProfile(u, { departmentsMap })));
}

module.exports = {
  buildDepartmentsMap,
  enrichUserProfile,
  enrichUsersList,
};
