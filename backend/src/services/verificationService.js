'use strict';

const db = require('../integrations/supabase/db');
const { supabase, supabaseAdmin, getClientWithAuth } = require('../integrations/supabase/client');
const { ROLES, normalizeRole } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCategoryId, resolveCoordinatorCategoryIds } = require('../constants/categories');
const { validateVerificationDecision } = require('../validators/verificationValidator');
const {
  isDemoAccount,
  buildUsersScopeMap,
  resolveRecordDemoScope,
  assertSameDemoScope,
  stripDemoDisplayMarkers,
  sanitizeDemoCodeDisplay,
} = require('../utils/demoScope');

const verificationService = {
  /**
   * Returns Pending achievements the calling user is authorized to verify.
   *
   * - Admin: sees all Pending achievements (optional category_id filter from query)
   * - Coordinator: sees ONLY the Pending achievements in their assigned category(ies)
   */
  async getPendingVerifications(user, categoryId = null) {
    const userRole = normalizeRole(user?.role);
    if (userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only Coordinators and Administrators can access the verification queue.'),
        { statusCode: 403 }
      );
    }

    const filters = { status: STATUS.PENDING };

    if (userRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (assignedCatIds.length === 0) {
        throw Object.assign(
          new Error('No category assigned to you. Contact an Administrator.'),
          { statusCode: 403 }
        );
      }
      if (assignedCatIds.length === 1) {
        filters.category_id = assignedCatIds[0];
      } else if (categoryId && assignedCatIds.includes(Number(categoryId))) {
        filters.category_id = Number(categoryId);
      } else {
        filters.category_ids = assignedCatIds;
      }
    } else if (categoryId) {
      // Admin: optional filter
      filters.category_id = categoryId;
    }

    const rows = await db.getAchievements(filters);
    if (!Array.isArray(rows) || rows.length === 0) return [];
    let usersMap = new Map();
    if (typeof db.getUsers === 'function') {
      try {
        usersMap = buildUsersScopeMap(await db.getUsers());
      } catch {
        // ignore
      }
    }
    const actorIsDemo = isDemoAccount(user);
    return rows
      .filter((a) => resolveRecordDemoScope(a, usersMap) === actorIsDemo)
      .map((a) =>
        actorIsDemo
          ? {
              ...a,
              ...(typeof a.title === 'string' ? { title: stripDemoDisplayMarkers(a.title) } : {}),
              ...(typeof a.team_name === 'string' ? { team_name: stripDemoDisplayMarkers(a.team_name) } : {}),
              ...(typeof a.student_name === 'string' ? { student_name: stripDemoDisplayMarkers(a.student_name) } : {}),
              ...(typeof a.student_usn === 'string' ? { student_usn: sanitizeDemoCodeDisplay(a.student_usn) } : {}),
            }
          : a
      );
  },

  /**
   * Records a Verified / Rejected decision using the atomic DB RPC.
   * The RPC `decide_achievement_verification` handles row-locking,
   * inserts the verification record, and updates the achievement status.
   */
  async recordDecision({ achievementId, decision, remarks }, reviewerUser, userToken = null) {
    const reviewerRole = normalizeRole(reviewerUser?.role);
    if (reviewerRole !== ROLES.COORDINATOR && reviewerRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: You do not have permission to verify or reject achievements.'),
        { statusCode: 403 }
      );
    }

    // Input validation
    const errors = validateVerificationDecision({ decision, remarks });
    if (errors.length > 0) {
      throw Object.assign(new Error(errors.join(' ')), { statusCode: 400 });
    }

    // Validate achievement existence & environment scope for Coordinators and Admins alike
    const targetAchievement = await db.getAchievementById(achievementId);
    if (!targetAchievement && reviewerRole === ROLES.COORDINATOR) {
      throw Object.assign(new Error(`Achievement ${achievementId} not found.`), { statusCode: 404 });
    }
    if (targetAchievement) {
      let ownerMap = null;
      if (typeof targetAchievement.is_demo !== 'boolean' && targetAchievement.student_id && db.getUserById) {
        const owner = await db.getUserById(targetAchievement.student_id);
        if (owner) ownerMap = new Map([[Number(owner.user_id), owner]]);
      }
      assertSameDemoScope(
        targetAchievement,
        reviewerUser,
        'Access denied: Cannot verify achievements from another environment.',
        ownerMap
      );
    }

    // Coordinator: enforce multi-category assignment authorization
    if (reviewerRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, reviewerUser.user_id);
      if (assignedCatIds.length === 0) {
        throw Object.assign(
          new Error('No category assigned to you. Contact an Administrator.'),
          { statusCode: 403 }
        );
      }
      const achievement = targetAchievement;
      if (!assignedCatIds.includes(Number(achievement.category_id))) {
        throw Object.assign(
          new Error('Unauthorized: This achievement belongs to a category not assigned to you.'),
          { statusCode: 403 }
        );
      }
      if (achievement.status !== STATUS.PENDING) {
        throw Object.assign(
          new Error(`Cannot record decision. Achievement is currently '${achievement.status}'.`),
          { statusCode: 409 }
        );
      }
    }

    // Select client: use authenticated user client with Bearer JWT when available
    // so PostgreSQL auth.uid() identifies the caller directly.
    // When using backend service-role client (auth.uid() is NULL), forward trusted reviewerUser.user_id.
    let authClient = null;
    if (userToken && typeof userToken === 'string' && !userToken.startsWith('mock_token_')) {
      authClient = getClientWithAuth(userToken);
    }
    const client = authClient || supabaseAdmin || supabase;

    // In mock/development test mode with mock_token_*
    const isMockToken = Boolean(userToken && typeof userToken === 'string' && userToken.startsWith('mock_token_'));
    if (!client || isMockToken) {
      return await db.recordVerification({
        achievementId: Number(achievementId),
        verifiedBy: reviewerUser.user_id,
        decision,
        remarks: remarks ? remarks.trim() : null,
      });
    }

    const rpcParams = {
      p_achievement_id: Number(achievementId),
      p_decision: decision,
      p_remarks: remarks ? remarks.trim() : null,
    };
    if (!authClient && reviewerUser?.user_id) {
      rpcParams.p_reviewer_user_id = Number(reviewerUser.user_id);
    }

    // Call the atomic SECURITY DEFINER RPC
    const { data, error } = await client.rpc('decide_achievement_verification', rpcParams);

    if (error) {
      const code = error.code;
      const isMissingRpc =
        code === 'PGRST202' ||
        error.message?.includes('Could not find the function') ||
        error.message?.includes('schema cache');

      if (isMissingRpc) {
        throw Object.assign(
          new Error('Atomic verification RPC is unavailable. Please apply Migration 001 before processing verifications.'),
          { statusCode: 503 }
        );
      }

      let statusCode = 500;
      if (code === '22023') statusCode = 400;
      else if (code === '28000' || code === '42501') statusCode = 403;
      else if (code === 'P0002') statusCode = 404;
      else if (code === '25006') statusCode = 409;

      throw Object.assign(new Error(error.message || 'Verification RPC failed.'), { statusCode });
    }

    return data;
  },

  /**
   * Returns all verification records for an achievement.
   * Students can see only their own / team achievements;
   * Coordinators only their assigned categories;
   * HOD only within their assigned department; Faculty denied.
   */
  async getVerificationHistory(achievementId, user) {
    const achievement = await db.getAchievementById(achievementId);
    if (!achievement) {
      throw Object.assign(new Error('Achievement not found.'), { statusCode: 404 });
    }

    const userRole = normalizeRole(user?.role);
    let historyOwnerMap = null;
    if (typeof achievement.is_demo !== 'boolean' && achievement.student_id && db.getUserById) {
      const ownerForScope = await db.getUserById(achievement.student_id);
      if (ownerForScope) historyOwnerMap = new Map([[Number(ownerForScope.user_id), ownerForScope]]);
    }
    assertSameDemoScope(achievement, user, 'Access denied: Cannot view verification history from another environment.', historyOwnerMap);

    if (userRole === ROLES.STUDENT && achievement.student_id !== user.user_id) {
      let isTeamMember = false;
      if (achievement.team_id && db.getTeamMembers) {
        try {
          const members = await db.getTeamMembers(achievement.team_id);
          isTeamMember = Array.isArray(members) && members.some(m => m.student_id === user.user_id);
        } catch (e) {
          isTeamMember = false;
        }
      }
      if (!isTeamMember) {
        throw Object.assign(
          new Error('Access denied: You can only view verification history for your own achievements.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      const achCatId = resolveCategoryId(achievement.category_id ?? achievement.category);
      if (assignedCatIds.length === 0 || !assignedCatIds.includes(achCatId)) {
        throw Object.assign(
          new Error('Access denied: This achievement falls outside your assigned coordinator category.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    } else if (userRole === ROLES.HOD) {
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      let ownerDeptId = achievement.dept_id ?? achievement.student_dept_id ?? achievement.users?.dept_id;
      if (ownerDeptId == null && achievement.student_id && db.getUserById) {
        const owner = await db.getUserById(achievement.student_id);
        ownerDeptId = owner?.dept_id;
      }
      if (ownerDeptId == null || Number(ownerDeptId) !== Number(user.dept_id)) {
        throw Object.assign(
          new Error('Access denied: You can only view verification history within your department.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Access denied: Unrecognized or unauthorized role.'),
        { statusCode: 403 }
      );
    }

    return await db.getVerificationsByAchievementId(achievementId);
  },
};

module.exports = verificationService;
