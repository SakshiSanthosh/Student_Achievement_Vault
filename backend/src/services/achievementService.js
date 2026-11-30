'use strict';

const db = require('../integrations/supabase/db');
const { ROLES } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCategoryId, resolveCategoryName } = require('../constants/categories');
const { normalizeLevel } = require('../constants/levels');
const { EDITABLE_FIELDS, validateUpdateAchievement } = require('../validators/achievementValidator');
const logger = require('../utils/logger');

const achievementService = {
  async getAchievements(filters = {}, user) {
    const queryFilters = { ...filters };

    // Role-based visibility enforcement
    if (user.role === ROLES.STUDENT) {
      queryFilters.student_id = user.user_id;
    } else if (user.role === ROLES.COORDINATOR) {
      if (filters.category_id) {
        queryFilters.category_id = filters.category_id;
      }
    }

    const list = await db.getAchievements(queryFilters);
    return this.enrichAchievements(list);
  },

  enrichAchievements(list) {
    if (!Array.isArray(list)) return [];
    return list.map(ach => ({
      ...ach,
      category: ach.category || resolveCategoryName(ach.category_id),
      type: ach.type || (ach.team_id ? 'Team' : 'Individual'),
      certificate_url: ach.certificate_url || (ach.certificate_file_id ? `/api/v1/files/stream/${ach.certificate_file_id}` : null),
      certificate_urls: Array.isArray(ach.certificate_urls) && ach.certificate_urls.length > 0
        ? ach.certificate_urls
        : (ach.certificate_file_id ? [`/api/v1/files/stream/${ach.certificate_file_id}`] : []),
      event_photo_url: ach.event_photo_url || (ach.stage_photo_file_id ? `/api/v1/files/stream/${ach.stage_photo_file_id}` : null),
      additional_picture_urls: Array.isArray(ach.additional_picture_urls) && ach.additional_picture_urls.length > 0
        ? ach.additional_picture_urls
        : (ach.stage_photo_file_id ? [`/api/v1/files/stream/${ach.stage_photo_file_id}`] : []),
    }));
  },

  async getAchievementById(achievementId, user) {
    const ach = await db.getAchievementById(achievementId);
    if (!ach) {
      throw Object.assign(
        new Error(`Achievement with ID ${achievementId} not found.`),
        { statusCode: 404 }
      );
    }

    let teamMembers = [];
    if (ach.team_id && db.getTeamMembers) {
      try {
        teamMembers = (await db.getTeamMembers(ach.team_id)) || [];
      } catch (e) {
        logger.warn(`Failed to resolve team members for achievement ${achievementId}:`, e.message);
      }
    }

    if (user.role === ROLES.STUDENT) {
      if (ach.student_id !== user.user_id) {
        if (ach.team_id) {
          const isMember = teamMembers.some(m => m.student_id === user.user_id);
          if (!isMember) {
            throw Object.assign(
              new Error('Access denied: You are not authorized to view this achievement.'),
              { statusCode: 403 }
            );
          }
        } else {
          throw Object.assign(
            new Error('Access denied: You can only view your own achievements.'),
            { statusCode: 403 }
          );
        }
      }
    }

    return {
      ...ach,
      category: ach.category || resolveCategoryName(ach.category_id),
      type: ach.type || (ach.team_id ? 'Team' : 'Individual'),
      members: teamMembers.length > 0 ? teamMembers.map(m => ({
        user_id: m.student_id,
        name: m.users?.name || '',
        usn: m.users?.usn_or_emp_id || '',
        email: m.users?.email || '',
        photo_url: m.users?.photo_file_id ? `/api/v1/files/stream/${m.users.photo_file_id}` : null,
        is_lead: m.student_id === ach.student_id,
      })) : undefined,
    };
  },

  async createAchievement(payload, user) {
    if (user.role !== ROLES.STUDENT && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Only active students can submit achievement records.'),
        { statusCode: 403 }
      );
    }

    const categoryId = resolveCategoryId(payload.category_id || payload.category);
    if (!categoryId) {
      throw Object.assign(new Error('Valid category is required.'), { statusCode: 400 });
    }

    const level = normalizeLevel(payload.level);
    if (!level) {
      throw Object.assign(new Error('Valid achievement level is required.'), { statusCode: 400 });
    }

    if (!payload.title || !payload.title.trim()) {
      throw Object.assign(new Error('title is required.'), { statusCode: 400 });
    }
    if (!payload.position || !payload.position.trim()) {
      throw Object.assign(new Error('position is required.'), { statusCode: 400 });
    }
    if (!payload.achievement_date) {
      throw Object.assign(new Error('achievement_date is required.'), { statusCode: 400 });
    }

    // Server-Side Duplicate Prevention
    const candidateParticipantIds = new Set();
    candidateParticipantIds.add(user.user_id);

    const proposedMemberIds = Array.isArray(payload.members)
      ? payload.members.map(m => (typeof m === 'object' && m ? (m.user_id || m.id) : m)).filter(Boolean)
      : (payload.member_ids || []);
    proposedMemberIds.forEach(id => candidateParticipantIds.add(Number(id)));

    if (db.findPotentialDuplicateAchievements) {
      const potentialDuplicates = await db.findPotentialDuplicateAchievements(payload.title, payload.achievement_date);
      if (potentialDuplicates && potentialDuplicates.length > 0) {
        for (const existingAch of potentialDuplicates) {
          const existingParticipantIds = new Set();
          if (existingAch.student_id) existingParticipantIds.add(existingAch.student_id);

          if (existingAch.team_id && db.getTeamMembers) {
            try {
              const teamMembers = await db.getTeamMembers(existingAch.team_id);
              if (Array.isArray(teamMembers)) {
                teamMembers.forEach(tm => existingParticipantIds.add(tm.student_id));
              }
            } catch (e) {
              // fallback
            }
          }

          const isDuplicate = [...candidateParticipantIds].some(id => existingParticipantIds.has(id));
          if (isDuplicate) {
            throw Object.assign(
              new Error(`Duplicate submission detected: An achievement for "${existingAch.title}" on ${existingAch.achievement_date} has already been recorded for this student or team.`),
              { statusCode: 409 }
            );
          }
        }
      }
    }

    // Handle Team creation and linking if payload represents a collaborative submission
    let teamId = payload.team_id || null;
    if (!teamId && (payload.type === 'Team' || payload.team_name)) {
      const memberIds = Array.isArray(payload.members)
        ? payload.members.map(m => (typeof m === 'object' && m ? (m.user_id || m.id) : m)).filter(Boolean)
        : (payload.member_ids || []);
      const teamService = require('./teamService');
      const teamRes = await teamService.createTeam({
        team_name: (payload.team_name || `${payload.title} Team`).trim(),
        member_ids: memberIds,
      }, user);
      teamId = teamRes.team ? teamRes.team.team_id : null;
    }

    const newRecord = {
      student_id:          user.user_id,
      category_id:         categoryId,
      title:               payload.title.trim(),
      description:         payload.description ? payload.description.trim() : '',
      level,
      position:            payload.position.trim(),
      achievement_date:    payload.achievement_date,
      place:               payload.place ? payload.place.trim() : null,
      organization_name:   payload.organization_name ? payload.organization_name.trim() : null,
      certificate_file_id: payload.certificate_file_id || payload.certificate_url || null,
      stage_photo_file_id: payload.stage_photo_file_id || payload.event_photo_url || null,
      team_id:             teamId,
      auto_filled:         Boolean(payload.auto_filled),
      extraction_confidence: payload.extraction_confidence ? Number(payload.extraction_confidence) : null,
      name_match:          Boolean(payload.name_match),
      status:              STATUS.PENDING,
      submitted_at:        new Date().toISOString(),
      data_source:         teamId ? 'TEAM_PORTAL' : 'STUDENT_PORTAL',
    };

    return await db.createAchievement(newRecord);
  },

  async updatePendingAchievement(achievementId, updates, user) {
    const existing = await db.getAchievementById(achievementId);
    if (!existing) {
      throw Object.assign(
        new Error(`Achievement with ID ${achievementId} not found.`),
        { statusCode: 404 }
      );
    }

    if (user.role === ROLES.STUDENT && existing.student_id !== user.user_id) {
      throw Object.assign(
        new Error('Unauthorized: You can only modify your own achievements.'),
        { statusCode: 403 }
      );
    }

    if (existing.status !== STATUS.PENDING && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error(`Cannot modify achievement. Current status is '${existing.status}'. Only 'Pending' records can be edited.`),
        { statusCode: 409 }
      );
    }

    if (user.role === ROLES.STUDENT) {
      const errors = validateUpdateAchievement(updates);
      if (errors.length > 0) {
        throw Object.assign(new Error(errors.join(' ')), { statusCode: 400 });
      }
    }

    const safeUpdates = {};
    for (const field of EDITABLE_FIELDS) {
      if (updates[field] !== undefined) {
        safeUpdates[field] = field === 'level'
          ? (normalizeLevel(updates[field]) || existing.level)
          : updates[field];
      }
    }

    return await db.updateAchievement(achievementId, safeUpdates);
  },

  /**
   * Resubmission: creates a NEW achievement record pointing back to the
   * rejected parent via resubmission_of_id. The old rejected record is
   * preserved as audit history (DB v3.2 design).
   */
  async resubmitAchievement(achievementId, resubmitData, user) {
    const existing = await db.getAchievementById(achievementId);
    if (!existing) {
      throw Object.assign(
        new Error(`Achievement with ID ${achievementId} not found.`),
        { statusCode: 404 }
      );
    }

    if (existing.student_id !== user.user_id && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: You can only resubmit your own achievements.'),
        { statusCode: 403 }
      );
    }

    if (existing.status !== STATUS.REJECTED && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error(`Can only resubmit achievements that are 'Rejected'. Current status: '${existing.status}'.`),
        { statusCode: 409 }
      );
    }

    // Build new record by copying parent fields, then applying allowlisted edits
    const newRecord = {
      student_id:             existing.student_id,
      category_id:            existing.category_id,
      title:                  existing.title,
      description:            existing.description,
      level:                  existing.level,
      position:               existing.position,
      achievement_date:       existing.achievement_date,
      place:                  existing.place,
      organization_name:      existing.organization_name,
      certificate_file_id:    existing.certificate_file_id,
      stage_photo_file_id:    existing.stage_photo_file_id,
      team_id:                existing.team_id,
      auto_filled:            false,
      extraction_confidence:  null,
      name_match:             false,
      data_source:            existing.data_source,
      status:                 STATUS.PENDING,
      submitted_at:           new Date().toISOString(),
      // DB v3.2 resubmission tracking
      resubmission_of_id:     existing.achievement_id,
      resubmission_cycle:     (existing.resubmission_cycle || 0) + 1,
    };

    // Apply allowlisted edits from student
    for (const field of EDITABLE_FIELDS) {
      if (resubmitData[field] !== undefined) {
        newRecord[field] = field === 'level'
          ? (normalizeLevel(resubmitData[field]) || existing.level)
          : resubmitData[field];
      }
    }

    return await db.createAchievement(newRecord);
  },
};

module.exports = achievementService;
