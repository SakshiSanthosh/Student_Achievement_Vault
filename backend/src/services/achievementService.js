'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCategoryId, resolveCategoryName, resolveCoordinatorCategoryIds } = require('../constants/categories');
const { normalizeLevel } = require('../constants/levels');
const { EDITABLE_FIELDS, validateUpdateAchievement } = require('../validators/achievementValidator');
const logger = require('../utils/logger');

function assertOwnedStorageRef(fileRef, user, existingRef = null) {
  if (!fileRef || user?.role === ROLES.ADMIN) return;
  const raw = String(fileRef).trim();
  if (!raw) return;

  if (existingRef && raw === String(existingRef).trim()) {
    return;
  }

  if (raw.includes('..') || /[\r\n\0]/.test(raw)) {
    throw Object.assign(new Error('Invalid file reference format.'), { statusCode: 400 });
  }

  const parsed = storageService.parseFileRef(raw);
  if (parsed) {
    if (parsed.bucket !== storageService.BUCKETS.CERTIFICATES) {
      throw Object.assign(
        new Error('Invalid storage bucket for achievement proof file.'),
        { statusCode: 403 }
      );
    }
    const ownerMatch = parsed.path.match(/^(?:students|event-photos)\/(\d+)\//);
    if (!ownerMatch || Number(ownerMatch[1]) !== Number(user?.user_id)) {
      throw Object.assign(
        new Error('Forbidden: You cannot attach another student\'s private file reference.'),
        { statusCode: 403 }
      );
    }
    return;
  }

  // Reject raw non-sb storage bucket paths trying to smuggle internal references
  if (/^(?:certificates|profile-photos|posters)\//i.test(raw)) {
    throw Object.assign(
      new Error('Forbidden: Unverified internal storage path reference is not permitted.'),
      { statusCode: 403 }
    );
  }
}

function canAccessAchievementCertificate(ach, user) {
  if (!user || !user.role) return true;
  const userRole = normalizeRole(user.role);
  if (userRole === ROLES.FACULTY) return false;
  if (userRole !== ROLES.STUDENT) return true;
  return Number(ach?.student_id) === Number(user.user_id);
}

async function resolveAccessibleFileUrl(fileRef) {
  if (!fileRef) return null;
  const str = String(fileRef);
  if (str.startsWith('data:') || str.startsWith('/api/')) {
    return str;
  }
  const parsed = storageService.parseFileRef(str);
  if (parsed) {
    const signed = await storageService.resolveAccessibleUrl(str, 3600);
    if (signed) return signed;
    return `/api/v1/files/stream/${encodeURIComponent(str)}`;
  }
  if (str.startsWith('http://') || str.startsWith('https://')) {
    return str;
  }
  return `/api/v1/files/stream/${encodeURIComponent(str)}`;
}

function toFileUrl(fileRef) {
  if (!fileRef) return null;
  const str = String(fileRef);
  if (str.startsWith('http://') || str.startsWith('https://') || str.startsWith('data:') || str.startsWith('/api/')) {
    return str;
  }
  return `/api/v1/files/stream/${encodeURIComponent(str)}`;
}

const achievementService = {
  async getAchievements(filters = {}, user) {
    const queryFilters = { ...filters };
    const userRole = normalizeRole(user?.role);

    // Role-based visibility enforcement (strip untrusted query overrides per role)
    if (userRole === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    } else if (userRole === ROLES.STUDENT) {
      delete queryFilters.dept_id;
      delete queryFilters.category_id;
      queryFilters.student_id = user.user_id;
    } else if (userRole === ROLES.COORDINATOR) {
      delete queryFilters.dept_id;
      delete queryFilters.student_id;
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (assignedCatIds.length === 0) {
        if (db.getCoordinatorCategory || db.getCoordinatorCategoriesForUser) {
          return [];
        }
      } else if (assignedCatIds.length === 1) {
        queryFilters.category_id = assignedCatIds[0];
      } else if (filters.category_id && assignedCatIds.includes(Number(filters.category_id))) {
        queryFilters.category_id = Number(filters.category_id);
      } else {
        delete queryFilters.category_id;
        queryFilters.category_ids = assignedCatIds;
      }
    } else if (userRole === ROLES.HOD) {
      delete queryFilters.student_id;
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      queryFilters.dept_id = Number(user.dept_id);
    } else if (userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Access denied: Unrecognized or unauthorized role.'),
        { statusCode: 403 }
      );
    }

    const list = await db.getAchievements(queryFilters);
    const enriched = this.enrichAchievements(list, user);
    const hydrated = await this._attachStudentAndTeamMetadata(enriched, user);

    if (userRole === ROLES.HOD) {
      const targetDeptId = Number(user.dept_id);
      return hydrated.filter((ach) => {
        const ownerDeptId = ach.student_dept_id ?? ach.dept_id;
        return ownerDeptId == null || Number(ownerDeptId) === targetDeptId;
      });
    }

    return hydrated;
  },

  async _attachStudentAndTeamMetadata(list, user = null) {
    if (!Array.isArray(list) || list.length === 0) return list;

    let usersMap = new Map();
    let deptsMap = new Map();

    try {
      if (db.getUsers) {
        const users = await db.getUsers();
        if (Array.isArray(users)) {
          users.forEach(u => usersMap.set(u.user_id, u));
        }
      }
      if (db.getDepartments) {
        const depts = await db.getDepartments();
        if (Array.isArray(depts)) {
          depts.forEach(d => deptsMap.set(d.dept_id, d.dept_name));
        }
      }
    } catch (e) {
      logger.warn('Metadata lookup skipped in achievementService:', e.message);
    }

    const result = [];
    for (const ach of list) {
      const owner = usersMap.get(ach.student_id);
      const deptName = owner?.dept_id ? (deptsMap.get(owner.dept_id) || '') : '';
      let members = ach.members;

      if (!Array.isArray(members) && ach.team_id && db.getTeamMembers) {
        try {
          const teamRows = await db.getTeamMembers(ach.team_id);
          if (Array.isArray(teamRows) && teamRows.length > 0) {
            members = teamRows.map(m => ({
              user_id: m.student_id,
              name: m.users?.name || usersMap.get(m.student_id)?.name || '',
              usn: m.users?.usn_or_emp_id || usersMap.get(m.student_id)?.usn_or_emp_id || '',
              email: m.users?.email || usersMap.get(m.student_id)?.email || '',
              department: m.users?.dept_id ? (deptsMap.get(m.users.dept_id) || '') : '',
              photo_url: toFileUrl(m.users?.photo_file_id || usersMap.get(m.student_id)?.photo_file_id),
              is_lead: m.student_id === ach.student_id,
            }));
          }
        } catch (e) {
          // ignore
        }
      }

      const allowCert = canAccessAchievementCertificate(ach, user);
      const resolvedCertUrl = allowCert
        ? (await resolveAccessibleFileUrl(ach.certificate_file_id) || ach.certificate_url)
        : null;
      const resolvedStageUrl = await resolveAccessibleFileUrl(ach.stage_photo_file_id) || ach.event_photo_url;
      const resolvedOwnerPhoto = await resolveAccessibleFileUrl(owner?.photo_file_id);

      if (Array.isArray(members)) {
        for (const m of members) {
          const rawPhoto = usersMap.get(m.user_id)?.photo_file_id;
          if (rawPhoto && storageService.parseFileRef(rawPhoto)) {
            m.photo_url = await resolveAccessibleFileUrl(rawPhoto);
          }
        }
      }

      result.push({
        ...ach,
        student_name: ach.student_name || owner?.name || '',
        student_usn: ach.student_usn || owner?.usn_or_emp_id || '',
        student_dept_id: owner?.dept_id ?? ach.student_dept_id ?? ach.dept_id ?? null,
        student_dept: ach.student_dept || deptName,
        student_photo: ach.student_photo || resolvedOwnerPhoto,
        certificate_file_id: allowCert ? ach.certificate_file_id : null,
        certificate_url: resolvedCertUrl,
        certificate_urls: allowCert
          ? (Array.isArray(ach.certificate_urls) && ach.certificate_urls.length > 0 && !storageService.parseFileRef(ach.certificate_file_id || '')
            ? ach.certificate_urls
            : (resolvedCertUrl ? [resolvedCertUrl] : []))
          : [],
        event_photo_url: resolvedStageUrl,
        additional_picture_urls: Array.isArray(ach.additional_picture_urls) && ach.additional_picture_urls.length > 0 && !storageService.parseFileRef(ach.stage_photo_file_id || '')
          ? ach.additional_picture_urls
          : (resolvedStageUrl ? [resolvedStageUrl] : []),
        members,
      });
    }
    return result;
  },

  enrichAchievements(list, user = null) {
    if (!Array.isArray(list)) return [];
    return list.map(ach => {
      const allowCert = canAccessAchievementCertificate(ach, user);
      const certUrl = allowCert ? (ach.certificate_url || toFileUrl(ach.certificate_file_id)) : null;
      const stageUrl = ach.event_photo_url || toFileUrl(ach.stage_photo_file_id);
      return {
        ...ach,
        category: ach.category || resolveCategoryName(ach.category_id),
        type: ach.type || (ach.team_id ? 'Team' : 'Individual'),
        certificate_file_id: allowCert ? ach.certificate_file_id : null,
        certificate_url: certUrl,
        certificate_urls: allowCert
          ? (Array.isArray(ach.certificate_urls) && ach.certificate_urls.length > 0
            ? ach.certificate_urls
            : (certUrl ? [certUrl] : []))
          : [],
        event_photo_url: stageUrl,
        additional_picture_urls: Array.isArray(ach.additional_picture_urls) && ach.additional_picture_urls.length > 0
          ? ach.additional_picture_urls
          : (stageUrl ? [stageUrl] : []),
      };
    });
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

    const userRole = normalizeRole(user?.role);

    if (userRole === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    } else if (userRole === ROLES.STUDENT) {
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
    } else if (userRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (assignedCatIds.length === 0 || !assignedCatIds.includes(Number(ach.category_id))) {
        throw Object.assign(
          new Error('Access denied: This achievement is outside your assigned category.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole === ROLES.HOD) {
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      if (db.getUserById) {
        const owner = await db.getUserById(ach.student_id);
        if (!owner || Number(owner.dept_id) !== Number(user.dept_id)) {
          throw Object.assign(
            new Error('Access denied: This achievement belongs to a different department.'),
            { statusCode: 403 }
          );
        }
      }
    } else if (userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Access denied: Unrecognized or unauthorized role.'),
        { statusCode: 403 }
      );
    }

    const allowCert = canAccessAchievementCertificate(ach, user);
    const resolvedCertUrl = allowCert
      ? (await resolveAccessibleFileUrl(ach.certificate_file_id) || ach.certificate_url)
      : null;
    const resolvedStageUrl = await resolveAccessibleFileUrl(ach.stage_photo_file_id) || ach.event_photo_url;
    const resolvedMembers = teamMembers.length > 0
      ? await Promise.all(teamMembers.map(async (m) => ({
          user_id: m.student_id,
          name: m.users?.name || '',
          usn: m.users?.usn_or_emp_id || '',
          email: m.users?.email || '',
          photo_url: await resolveAccessibleFileUrl(m.users?.photo_file_id),
          is_lead: m.student_id === ach.student_id,
        })))
      : undefined;

    return {
      ...ach,
      category: ach.category || resolveCategoryName(ach.category_id),
      type: ach.type || (ach.team_id ? 'Team' : 'Individual'),
      certificate_file_id: allowCert ? ach.certificate_file_id : null,
      certificate_url: resolvedCertUrl,
      certificate_urls: allowCert && resolvedCertUrl ? [resolvedCertUrl] : [],
      event_photo_url: resolvedStageUrl,
      additional_picture_urls: resolvedStageUrl ? [resolvedStageUrl] : [],
      members: resolvedMembers,
    };
  },

  async createAchievement(payload, user) {
    if (user.role !== ROLES.STUDENT && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Only active students can submit achievement records.'),
        { statusCode: 403 }
      );
    }

    if (user.is_active === false && user.approval_status !== 'Pending') {
      throw Object.assign(
        new Error('Deactivated user accounts cannot submit achievements.'),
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

    const certRef = payload.certificate_file_id || payload.certificate_url || null;
    const stageRef = payload.stage_photo_file_id || payload.event_photo_url || null;
    assertOwnedStorageRef(certRef, user);
    assertOwnedStorageRef(stageRef, user);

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

    if (updates.certificate_file_id !== undefined) {
      assertOwnedStorageRef(updates.certificate_file_id, user, existing.certificate_file_id);
    }
    if (updates.stage_photo_file_id !== undefined) {
      assertOwnedStorageRef(updates.stage_photo_file_id, user, existing.stage_photo_file_id);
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

    if (resubmitData.certificate_file_id !== undefined) {
      assertOwnedStorageRef(resubmitData.certificate_file_id, user, existing.certificate_file_id);
    }
    if (resubmitData.stage_photo_file_id !== undefined) {
      assertOwnedStorageRef(resubmitData.stage_photo_file_id, user, existing.stage_photo_file_id);
    }

    // Check against active (non-rejected) duplicate submissions (handles NULL achievement_date too)
    if (db.findPotentialDuplicateAchievements) {
      const candidateTitle = (resubmitData.title || existing.title || '').trim();
      const candidateDate = resubmitData.achievement_date !== undefined
        ? resubmitData.achievement_date
        : existing.achievement_date;
      const existingActives = await db.findPotentialDuplicateAchievements(candidateTitle, candidateDate);
      const conflict = (existingActives || []).find(
        (row) => row.achievement_id !== existing.achievement_id && row.student_id === existing.student_id
      );
      if (conflict) {
        throw Object.assign(
          new Error(`Duplicate resubmission blocked: "${candidateTitle}" is already active under achievement ID ${conflict.achievement_id}.`),
          { statusCode: 409 }
        );
      }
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
