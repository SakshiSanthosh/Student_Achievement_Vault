'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const teamService = require('./teamService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { resolveCategoryId, resolveCategoryName } = require('../constants/categories');
const { normalizeLevel, LEVELS } = require('../constants/levels');
const {
  EDITABLE_PARTICIPATION_FIELDS,
  validateCreateParticipation,
  validateUpdateParticipation,
} = require('../validators/participationValidator');
const logger = require('../utils/logger');
const {
  isDemoAccount,
  resolveRecordDemoScope,
  stripDemoDisplayMarkers,
  sanitizeDemoUserDisplay,
} = require('../utils/demoScope');

function assertOwnedCertificateRef(fileRef, user, existingRef = null) {
  if (!fileRef || normalizeRole(user?.role) === ROLES.ADMIN) return;
  const raw = String(fileRef).trim();
  if (!raw) return;

  if (existingRef && raw === String(existingRef).trim()) {
    return;
  }

  if (raw.includes('..') || /[\r\n\0]/.test(raw)) {
    throw Object.assign(new Error('Invalid certificate file reference format.'), { statusCode: 400 });
  }

  const parsed = storageService.parseFileRef(raw);
  if (parsed) {
    if (parsed.bucket !== storageService.BUCKETS.CERTIFICATES) {
      throw Object.assign(
        new Error('Invalid storage bucket for participation certificate.'),
        { statusCode: 403 }
      );
    }
    const ownerMatch = parsed.path.match(/^students\/(\d+)\//);
    if (!ownerMatch || Number(ownerMatch[1]) !== Number(user?.user_id)) {
      throw Object.assign(
        new Error('Forbidden: You cannot attach another student\'s private certificate reference.'),
        { statusCode: 403 }
      );
    }
    return;
  }

  if (/^(?:certificates|profile-photos|posters)\//i.test(raw)) {
    throw Object.assign(
      new Error('Forbidden: Unverified internal storage path reference is not permitted.'),
      { statusCode: 403 }
    );
  }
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

async function hydrateParticipationRecord(row, usersMap = null, deptsMap = null) {
  if (!row) return null;

  let localUsersMap = usersMap;
  let localDeptsMap = deptsMap;

  if (!localUsersMap && row.team_id && db.getUsers) {
    localUsersMap = new Map();
    try {
      const users = await db.getUsers();
      (users || []).forEach((u) => localUsersMap.set(u.user_id, u));
    } catch (e) {
      logger.warn('Users lookup skipped in participationService:', e.message);
    }
  }
  if (!localDeptsMap && row.team_id && db.getDepartments) {
    localDeptsMap = new Map();
    try {
      const depts = await db.getDepartments();
      (depts || []).forEach((d) => localDeptsMap.set(d.dept_id, d.dept_name));
    } catch (e) {
      logger.warn('Departments lookup skipped in participationService:', e.message);
    }
  }

  let members = [];
  const partIsDemo = resolveRecordDemoScope(row, localUsersMap);
  if (row.team_id && db.getTeamMembers) {
    try {
      const teamRows = await db.getTeamMembers(row.team_id);
      if (Array.isArray(teamRows) && teamRows.length > 0) {
        members = teamRows.map((m) => {
          const rawMemberUser = m.users || localUsersMap?.get(m.student_id);
          const cleanMember = rawMemberUser && (partIsDemo || isDemoAccount(rawMemberUser))
            ? sanitizeDemoUserDisplay({ ...rawMemberUser, is_demo: true })
            : rawMemberUser;
          return {
            user_id: m.student_id,
            name: cleanMember?.name || '',
            usn: cleanMember?.usn_or_emp_id || '',
            email: cleanMember?.email || '',
            department: cleanMember?.dept_id ? (localDeptsMap?.get(cleanMember.dept_id) || '') : '',
            is_lead: Number(m.student_id) === Number(row.student_id),
          };
        });
      }
    } catch (e) {
      logger.warn(`Failed team member lookup for participation ${row.participation_id}:`, e.message);
    }
  }

  const certUrl = await resolveAccessibleFileUrl(row.certificate_file_id);
  const categoryName = row.categories?.category_name || row.category || resolveCategoryName(row.category_id);

  return {
    ...row,
    ...(partIsDemo ? {
      event_name: stripDemoDisplayMarkers(row.event_name),
      ...(row.team_name ? { team_name: stripDemoDisplayMarkers(row.team_name) } : {}),
    } : {}),
    record_type: 'Participation',
    requires_verification: false,
    verification_status: 'Recorded',
    category: categoryName,
    type: row.participation_type || (row.team_id ? 'Team' : 'Individual'),
    certificate_url: certUrl,
    certificate_urls: certUrl ? [certUrl] : [],
    members,
  };
}

function assertStudentActor(user) {
  const role = normalizeRole(user?.role);
  if (role !== ROLES.STUDENT) {
    throw Object.assign(
      new Error('Only active students can create or manage participation records.'),
      { statusCode: 403 }
    );
  }
  if (user.is_active === false) {
    throw Object.assign(
      new Error('Deactivated user accounts cannot manage participation records.'),
      { statusCode: 403 }
    );
  }
}

const participationService = {
  async getMyParticipations(filters = {}, user) {
    assertStudentActor(user);

    const queryFilters = {};
    if (filters.category_id || filters.category) {
      const catId = resolveCategoryId(filters.category_id || filters.category);
      if (catId) queryFilters.category_id = catId;
    }
    if (filters.level) {
      const normalized = normalizeLevel(filters.level);
      if (normalized) queryFilters.level = normalized;
    }

    const rows = await db.getParticipationsByStudent(user.user_id, queryFilters);
    if (!Array.isArray(rows) || rows.length === 0) return [];

    let usersMap = null;
    let deptsMap = null;
    if (rows.some((r) => r.team_id)) {
      usersMap = new Map();
      deptsMap = new Map();
      try {
        if (db.getUsers) {
          const users = await db.getUsers();
          (users || []).forEach((u) => usersMap.set(u.user_id, u));
        }
        if (db.getDepartments) {
          const depts = await db.getDepartments();
          (depts || []).forEach((d) => deptsMap.set(d.dept_id, d.dept_name));
        }
      } catch (e) {
        logger.warn('Metadata lookup skipped in getMyParticipations:', e.message);
      }
    }

    return await Promise.all(rows.map((r) => hydrateParticipationRecord(r, usersMap, deptsMap)));
  },

  async getParticipationById(participationId, user) {
    assertStudentActor(user);

    const record = await db.getParticipationById(participationId);
    if (!record) {
      throw Object.assign(
        new Error(`Participation record with ID ${participationId} not found.`),
        { statusCode: 404 }
      );
    }

    if (Number(record.student_id) !== Number(user.user_id)) {
      throw Object.assign(
        new Error('Access denied: You can only view your own participation records.'),
        { statusCode: 403 }
      );
    }

    return await hydrateParticipationRecord(record);
  },

  async createParticipation(payload, user) {
    assertStudentActor(user);

    const { errors, categoryId } = validateCreateParticipation(payload);
    if (errors.length > 0) {
      throw Object.assign(new Error(errors.join(' ')), { statusCode: 400 });
    }

    const certRef = String(payload.certificate_file_id || payload.certificate_url).trim();
    assertOwnedCertificateRef(certRef, user);

    const level = normalizeLevel(payload.level) || LEVELS.COLLEGE;
    const participationType =
      payload.participation_type === 'Team' || (Array.isArray(payload.members) && payload.members.length > 0)
        ? 'Team'
        : 'Individual';

    let teamId = null;
    if (participationType === 'Team') {
      const memberIds = Array.isArray(payload.members)
        ? payload.members.map((m) => (typeof m === 'object' && m ? (m.user_id || m.id) : m)).filter(Boolean)
        : (payload.member_ids || []);

      if (memberIds.length > 0) {
        const teamRes = await teamService.createTeam({
          team_name: (payload.team_name || `${payload.event_name.trim()} Team`).trim(),
          member_ids: memberIds,
        }, user);
        teamId = teamRes.team ? teamRes.team.team_id : null;
      }
    }

    const newRecord = {
      student_id: user.user_id,
      category_id: categoryId,
      event_name: payload.event_name.trim(),
      organizer_name: payload.organizer_name.trim(),
      event_date: payload.event_date.trim(),
      level,
      participation_type: participationType,
      team_name: participationType === 'Team' && payload.team_name ? payload.team_name.trim() : null,
      team_id: teamId,
      place: payload.place ? payload.place.trim() : null,
      description: payload.description ? payload.description.trim() : '',
      certificate_file_id: certRef,
      ...(isDemoAccount(user) ? { is_demo: true } : {}),
    };

    const created = await db.createParticipation(newRecord);
    return await hydrateParticipationRecord(created);
  },

  async updateParticipation(participationId, updates, user) {
    assertStudentActor(user);

    const existing = await db.getParticipationById(participationId);
    if (!existing) {
      throw Object.assign(
        new Error(`Participation record with ID ${participationId} not found.`),
        { statusCode: 404 }
      );
    }

    if (Number(existing.student_id) !== Number(user.user_id)) {
      throw Object.assign(
        new Error('Access denied: You can only modify your own participation records.'),
        { statusCode: 403 }
      );
    }

    const errors = validateUpdateParticipation(updates);
    if (errors.length > 0) {
      throw Object.assign(new Error(errors.join(' ')), { statusCode: 400 });
    }

    const normalizedUpdates = { ...updates };
    if (normalizedUpdates.category !== undefined && normalizedUpdates.category_id === undefined) {
      normalizedUpdates.category_id = resolveCategoryId(normalizedUpdates.category);
    } else if (normalizedUpdates.category_id !== undefined) {
      normalizedUpdates.category_id = resolveCategoryId(normalizedUpdates.category_id);
    }

    if (normalizedUpdates.certificate_file_id !== undefined) {
      assertOwnedCertificateRef(
        normalizedUpdates.certificate_file_id,
        user,
        existing.certificate_file_id
      );
    }

    const safeUpdates = {};
    for (const field of EDITABLE_PARTICIPATION_FIELDS) {
      if (normalizedUpdates[field] !== undefined) {
        if (field === 'level') {
          safeUpdates.level = normalizeLevel(normalizedUpdates.level) || existing.level;
        } else if (typeof normalizedUpdates[field] === 'string') {
          safeUpdates[field] = normalizedUpdates[field].trim();
        } else {
          safeUpdates[field] = normalizedUpdates[field];
        }
      }
    }

    if (normalizedUpdates.participation_type === 'Individual') {
      safeUpdates.team_id = null;
    } else if (normalizedUpdates.participation_type === 'Team' && !existing.team_id) {
      const memberIds = Array.isArray(normalizedUpdates.members)
        ? normalizedUpdates.members.map((m) => (typeof m === 'object' && m ? (m.user_id || m.id) : m)).filter(Boolean)
        : (normalizedUpdates.member_ids || []);
      if (memberIds.length > 0) {
        const teamRes = await teamService.createTeam({
          team_name: (safeUpdates.team_name || existing.team_name || `${safeUpdates.event_name || existing.event_name} Team`).trim(),
          member_ids: memberIds,
        }, user);
        if (teamRes.team?.team_id) {
          safeUpdates.team_id = teamRes.team.team_id;
        }
      }
    }

    const updated = await db.updateParticipation(participationId, safeUpdates);
    return await hydrateParticipationRecord(updated);
  },

  async deleteParticipation(participationId, user) {
    assertStudentActor(user);

    const existing = await db.getParticipationById(participationId);
    if (!existing) {
      throw Object.assign(
        new Error(`Participation record with ID ${participationId} not found.`),
        { statusCode: 404 }
      );
    }

    if (Number(existing.student_id) !== Number(user.user_id)) {
      throw Object.assign(
        new Error('Access denied: You can only delete your own participation records.'),
        { statusCode: 403 }
      );
    }

    await db.deleteParticipation(participationId);
    return { deleted: true, participation_id: Number(participationId) };
  },
};

module.exports = participationService;
