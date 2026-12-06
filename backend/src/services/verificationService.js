'use strict';

const db = require('../integrations/supabase/db');
const { supabase, supabaseAdmin, getClientWithAuth } = require('../integrations/supabase/client');
const { ROLES } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { validateVerificationDecision } = require('../validators/verificationValidator');

const verificationService = {
  /**
   * Returns Pending achievements the calling user is authorized to verify.
   *
   * - Admin: sees all Pending achievements (optional category_id filter from query)
   * - Coordinator: sees ONLY the Pending achievements in their assigned category
   */
  async getPendingVerifications(user, categoryId = null) {
    if (user.role !== ROLES.COORDINATOR && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only Coordinators and Administrators can access the verification queue.'),
        { statusCode: 403 }
      );
    }

    const filters = { status: STATUS.PENDING };

    if (user.role === ROLES.COORDINATOR) {
      // Enforce: coordinator can only see their assigned category
      const assignment = await db.getCoordinatorCategory(user.user_id);
      if (!assignment) {
        throw Object.assign(
          new Error('No category assigned to you. Contact an Administrator.'),
          { statusCode: 403 }
        );
      }
      filters.category_id = assignment.category_id;
    } else if (categoryId) {
      // Admin: optional filter
      filters.category_id = categoryId;
    }

    return await db.getAchievements(filters);
  },

  /**
   * Records a Verified / Rejected decision using the atomic DB RPC.
   * The RPC `decide_achievement_verification` handles row-locking,
   * inserts the verification record, and updates the achievement status.
   */
  async recordDecision({ achievementId, decision, remarks }, reviewerUser, userToken = null) {
    if (reviewerUser.role !== ROLES.COORDINATOR && reviewerUser.role !== ROLES.ADMIN) {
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

    // Coordinator: enforce category authorization
    if (reviewerUser.role === ROLES.COORDINATOR) {
      const assignment = await db.getCoordinatorCategory(reviewerUser.user_id);
      if (!assignment) {
        throw Object.assign(
          new Error('No category assigned to you. Contact an Administrator.'),
          { statusCode: 403 }
        );
      }
      const achievement = await db.getAchievementById(achievementId);
      if (!achievement) {
        throw Object.assign(new Error(`Achievement ${achievementId} not found.`), { statusCode: 404 });
      }
      if (achievement.category_id !== assignment.category_id) {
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
      p_decision:        decision,
      p_remarks:         remarks ? remarks.trim() : null,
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
   * Students can only see history for their own achievements.
   */
  async getVerificationHistory(achievementId, user) {
    const achievement = await db.getAchievementById(achievementId);
    if (!achievement) {
      throw Object.assign(new Error('Achievement not found.'), { statusCode: 404 });
    }

    if (user.role === ROLES.STUDENT && achievement.student_id !== user.user_id) {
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
    }

    return await db.getVerificationsByAchievementId(achievementId);
  },
};

module.exports = verificationService;
