'use strict';

const db = require('../integrations/supabase/db');
const { ROLES, normalizeRole } = require('../constants/roles');
const { CATEGORIES, resolveCategoryId, resolveCategoryName } = require('../constants/categories');

const coordinatorService = {
  /**
   * Returns the category assignment for a single coordinator.
   */
  async getMyAssignedCategory(coordinatorId) {
    const assignment = await db.getCoordinatorCategory(coordinatorId);
    if (!assignment) return null;
    return {
      ...assignment,
      category_name: resolveCategoryName(assignment.category_id),
    };
  },

  /**
   * Returns all category assignments for a single coordinator (multi-category support).
   */
  async getMyAssignedCategories(coordinatorId) {
    const rows = db.getCoordinatorCategoriesForUser
      ? await db.getCoordinatorCategoriesForUser(coordinatorId)
      : [];
    let list = Array.isArray(rows) ? rows : [];
    if (list.length === 0 && db.getCoordinatorCategory) {
      const single = await db.getCoordinatorCategory(coordinatorId);
      list = single ? [single] : [];
    }

    return list.map((a) => ({
      ...a,
      category_name: resolveCategoryName(a.category_id),
    }));
  },

  /**
   * Returns all 5 categories with their coordinator assignment status (Admin use).
   * Categories: Technical (1), Sports (2), Cultural (3), Academic (4), Other (5)
   */
  async getAllAssignments() {
    const rawAssignments = await db.getCoordinatorCategories();

    // Map each standard category (1 through 5)
    const result = Object.entries(CATEGORIES).map(([catIdStr, catName]) => {
      const catId = Number(catIdStr);
      const match = (rawAssignments || []).find(a => a.category_id === catId);
      return {
        category_id: catId,
        category_name: catName,
        assignment_id: match ? match.assignment_id : null,
        assigned_at: match ? match.assigned_at : null,
        assigned_by: match ? match.assigned_by : null,
        coordinator: match && match.users ? {
          user_id: match.users.user_id,
          name: match.users.name,
          email: match.users.email,
          usn_or_emp_id: match.users.usn_or_emp_id,
          role: match.users.role,
          is_active: match.users.is_active,
        } : (match ? { user_id: match.coordinator_id } : null),
        is_assigned: Boolean(match),
      };
    });

    return result;
  },

  /**
   * Returns all active users eligible to be assigned as a coordinator.
   */
  async getEligibleUsers() {
    return await db.getEligibleCoordinators();
  },

  /**
   * Assign or reassign a coordinator to a category (Admin only).
   * Validates active status and role, updates category assignment immediately.
   * If a previous coordinator held this category, their access is removed immediately.
   */
  async assignCategory(coordinatorId, categoryId, adminUserId) {
    const resolvedCatId = resolveCategoryId(categoryId);
    if (!resolvedCatId) {
      throw Object.assign(
        new Error(`Invalid category ID: ${categoryId}. Valid: 1 (Technical), 2 (Sports), 3 (Cultural), 4 (Academic), 5 (Other).`),
        { statusCode: 400 }
      );
    }

    const user = await db.getUserById(coordinatorId);
    if (!user) {
      throw Object.assign(new Error(`User with ID ${coordinatorId} not found.`), { statusCode: 404 });
    }

    if (!user.is_active) {
      throw Object.assign(
        new Error(`Cannot assign inactive user '${user.name}' as Coordinator.`),
        { statusCode: 400 }
      );
    }

    // Ensure user has Coordinator role (promote Faculty if applicable)
    const userRole = normalizeRole(user.role);
    if (userRole === ROLES.FACULTY) {
      await db.updateUser(user.user_id, { role: ROLES.COORDINATOR });
    } else if (userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error(`User '${user.name}' has role '${user.role}'. Only Faculty, Coordinators, or Admins can be assigned as category coordinators.`),
        { statusCode: 400 }
      );
    }

    // Persist assignment
    const assignment = await db.assignCoordinatorCategory(coordinatorId, resolvedCatId, adminUserId);

    return {
      ...assignment,
      category_name: resolveCategoryName(resolvedCatId),
      coordinator: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        usn_or_emp_id: user.usn_or_emp_id,
      },
    };
  },

  /**
   * Remove the coordinator assignment for a given category (Admin only).
   */
  async removeAssignment(categoryId) {
    const resolvedCatId = resolveCategoryId(categoryId);
    if (!resolvedCatId) {
      throw Object.assign(new Error(`Invalid category ID: ${categoryId}.`), { statusCode: 400 });
    }
    return await db.removeCoordinatorCategory(resolvedCatId);
  },
};

module.exports = coordinatorService;
