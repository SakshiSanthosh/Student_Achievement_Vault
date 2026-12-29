'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCategoryId, resolveCoordinatorCategoryIds } = require('../constants/categories');
const logger = require('../utils/logger');
const {
  isDemoAccount,
  resolveRecordDemoScope,
  assertSameDemoScope,
  stripDemoDisplayMarkers,
  sanitizeDemoCodeDisplay,
  sanitizeDemoUserDisplay,
  sanitizeDemoPosterEditData,
} = require('../utils/demoScope');

function sanitizeTemplateDisplay(tmpl, forceDemo = false) {
  if (!tmpl || typeof tmpl !== 'object') return tmpl;
  const isDemo = Boolean(forceDemo || resolveRecordDemoScope(tmpl));
  if (!isDemo) return tmpl;
  const lc = tmpl.layout_config && typeof tmpl.layout_config === 'object'
    ? {
        ...tmpl.layout_config,
        ...(typeof tmpl.layout_config.subHeaderText === 'string'
          ? { subHeaderText: stripDemoDisplayMarkers(tmpl.layout_config.subHeaderText) }
          : {}),
      }
    : tmpl.layout_config;
  return {
    ...tmpl,
    ...(typeof tmpl.template_name === 'string'
      ? { template_name: stripDemoDisplayMarkers(tmpl.template_name) }
      : {}),
    layout_config: lc,
  };
}

function assertCoordinatorOrAdmin(user, message) {
  const userRole = normalizeRole(user?.role);
  if (!user || (userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN)) {
    throw Object.assign(new Error(message), { statusCode: 403 });
  }
}

async function getPosterLinkedAchievementIds(poster) {
  const ids = new Set();
  if (poster?.achievement_id) ids.add(Number(poster.achievement_id));
  if (Array.isArray(poster?.achievement_ids)) {
    for (const id of poster.achievement_ids) {
      if (id) ids.add(Number(id));
    }
  }
  if (poster?.poster_id && db.getPosterAchievements) {
    try {
      const links = await db.getPosterAchievements(poster.poster_id);
      if (Array.isArray(links)) {
        for (const l of links) {
          if (l?.achievement_id) ids.add(Number(l.achievement_id));
        }
      }
    } catch (e) {
      logger.warn(`Failed loading poster_achievements for poster ${poster.poster_id}:`, e.message);
    }
  }
  return Array.from(ids).filter((n) => !Number.isNaN(n));
}

async function loadAchievementCached(achId, context = {}) {
  if (!achId || !db.getAchievementById) return null;
  if (context.achievementsById?.has(achId)) {
    return context.achievementsById.get(achId);
  }
  const ach = await db.getAchievementById(achId);
  if (context.achievementsById) {
    context.achievementsById.set(achId, ach || null);
  }
  return ach || null;
}

async function loadUserCached(userId, context = {}) {
  if (!userId || !db.getUserById) return null;
  if (context.usersById?.has(userId)) {
    return context.usersById.get(userId);
  }
  const u = await db.getUserById(userId);
  if (context.usersById) {
    context.usersById.set(userId, u || null);
  }
  return u || null;
}

async function assertPosterDemoScope(poster, user, context = {}) {
  if (!poster || !user) return false;
  const actorIsDemo = isDemoAccount(user);
  if (typeof poster.is_demo === 'boolean') {
    return poster.is_demo === actorIsDemo;
  }
  if (poster.generated_by != null) {
    const creator = await loadUserCached(poster.generated_by, context);
    if (creator) {
      return isDemoAccount(creator) === actorIsDemo;
    }
  }
  const achIds = Array.isArray(context.linkedIds)
    ? context.linkedIds
    : await getPosterLinkedAchievementIds(poster);
  if (achIds.length > 0) {
    const primaryAch = await loadAchievementCached(achIds[0], context);
    if (primaryAch) {
      if (typeof primaryAch.is_demo === 'boolean') {
        return primaryAch.is_demo === actorIsDemo;
      }
      if (primaryAch.student_id != null) {
        const achOwner = await loadUserCached(primaryAch.student_id, context);
        if (achOwner) return isDemoAccount(achOwner) === actorIsDemo;
      }
    }
  }
  return resolveRecordDemoScope(poster) === actorIsDemo;
}

async function canUserAccessPoster(poster, user, context = {}) {
  const userRole = normalizeRole(user?.role);
  if (!poster || !user || !userRole) return false;
  const sameScope = await assertPosterDemoScope(poster, user, context);
  if (!sameScope) return false;
  if (userRole === ROLES.ADMIN) return true;

  const achIds = Array.isArray(context.linkedIds)
    ? context.linkedIds
    : await getPosterLinkedAchievementIds(poster);

  const linkedAchs = (
    await Promise.all(achIds.map((id) => loadAchievementCached(id, context)))
  ).filter(Boolean);

  if (userRole === ROLES.COORDINATOR) {
    const allowedCatIds = context.coordinatorCatIds
      || (await resolveCoordinatorCategoryIds(db, user.user_id));
    if (allowedCatIds.length === 0) return false;
    if (achIds.length === 0) {
      return Number(poster.generated_by) === Number(user.user_id);
    }
    if (linkedAchs.length !== achIds.length) {
      return false;
    }
    return linkedAchs.every((a) => allowedCatIds.includes(resolveCategoryId(a.category_id ?? a.category)));
  }

  if (userRole === ROLES.FACULTY) return false;

  if (userRole === ROLES.HOD) {
    if (!user.dept_id) return false;
    if (poster.is_published !== true) return false;
    for (const ach of linkedAchs) {
      let ownerDeptId = ach.dept_id ?? ach.student_dept_id;
      if (ownerDeptId == null && ach.student_id) {
        const owner = await loadUserCached(ach.student_id, context);
        ownerDeptId = owner?.dept_id;
      }
      if (ownerDeptId != null && Number(ownerDeptId) === Number(user.dept_id)) {
        return true;
      }
    }
    return false;
  }

  if (userRole === ROLES.STUDENT) {
    if (poster.is_published !== true) return false;
    return linkedAchs.some(
      (a) => Number(a.student_id) === Number(user.user_id) && a.status === STATUS.VERIFIED
    );
  }

  return false;
}

async function assertCanAccessPoster(poster, user, message, context = {}) {
  if (!user || !user.role) {
    throw Object.assign(new Error('Authentication required to access posters.'), { statusCode: 401 });
  }
  const allowed = await canUserAccessPoster(poster, user, context);
  if (!allowed) {
    throw Object.assign(
      new Error(message || 'Access denied: You are not authorized to access this poster.'),
      { statusCode: 403 }
    );
  }
}

async function enrichPoster(poster, preloadedAchievementIds = null, context = {}) {
  if (!poster) return null;

  const achievementIds = Array.isArray(preloadedAchievementIds)
    ? preloadedAchievementIds
    : await getPosterLinkedAchievementIds(poster);

  let posterUrl = poster.poster_url || null;
  if (!posterUrl && poster.poster_file_id) {
    posterUrl = await storageService.resolveAccessibleUrl(poster.poster_file_id, 86400);
  }

  const posterIsDemo = resolveRecordDemoScope(poster);
  const cleanEditData = sanitizeDemoPosterEditData(poster.edit_data, posterIsDemo) || {};

  // Hydrate missing achievement & template metadata on read (never mutating stored DB rows)
  let linkedAchievements = [];
  if (achievementIds.length > 0 && typeof db.getAchievementById === 'function') {
    try {
      let deptsMap = context.deptsMap;
      if (!deptsMap && typeof db.getDepartments === 'function') {
        try {
          const depts = await db.getDepartments();
          deptsMap = new Map((depts || []).map((d) => [Number(d.dept_id), d.dept_name]));
          context.deptsMap = deptsMap;
        } catch {
          deptsMap = new Map();
        }
      }
      const rawLinked = (await Promise.all(achievementIds.map((id) => loadAchievementCached(id, context)))).filter(Boolean);
      linkedAchievements = await Promise.all(
        rawLinked.map(async (ach) => {
          const owner = ach.student_id ? await loadUserCached(ach.student_id, context) : null;
          const cleanOwner = owner ? sanitizeDemoUserDisplay({ ...owner, is_demo: posterIsDemo || isDemoAccount(owner) }) : null;
          let members = Array.isArray(ach.members) ? ach.members : [];
          if (members.length === 0 && ach.team_id && typeof db.getTeamMembers === 'function') {
            try {
              const teamRows = await db.getTeamMembers(ach.team_id);
              if (Array.isArray(teamRows) && teamRows.length > 0) {
                members = teamRows.map((m) => {
                  const rawM = m.users || {};
                  const cleanM = sanitizeDemoUserDisplay({ ...rawM, is_demo: posterIsDemo || isDemoAccount(rawM) });
                  return {
                    user_id: m.student_id,
                    name: cleanM.name || '',
                    usn: cleanM.usn_or_emp_id || '',
                    department: cleanM.dept_id ? (deptsMap?.get(Number(cleanM.dept_id)) || '') : '',
                  };
                });
              }
            } catch {
              // ignore member lookup error
            }
          }
          const deptName = ach.student_dept || (cleanOwner?.dept_id ? deptsMap?.get(Number(cleanOwner.dept_id)) : '') || '';
          const studentName = cleanOwner?.name || (posterIsDemo ? stripDemoDisplayMarkers(ach.student_name) : ach.student_name) || '';
          const studentUsn = cleanOwner?.usn_or_emp_id || (posterIsDemo ? sanitizeDemoCodeDisplay(ach.student_usn) : ach.student_usn) || '';
          return {
            achievement_id: ach.achievement_id,
            title: posterIsDemo ? stripDemoDisplayMarkers(ach.title) : ach.title,
            position: ach.position || '',
            level: ach.level || '',
            achievement_date: ach.achievement_date || '',
            type: ach.type || (ach.team_id ? 'Team' : 'Individual'),
            team_name: ach.team_name ? (posterIsDemo ? stripDemoDisplayMarkers(ach.team_name) : ach.team_name) : '',
            student_name: studentName,
            student_usn: studentUsn,
            student_dept: deptName,
            members,
          };
        })
      );
    } catch {
      // ignore hydration lookup failure
    }
  }

  let hydratedEditData = { ...cleanEditData };
  if (linkedAchievements.length > 0) {
    const primary = linkedAchievements[0];
    const allNames = [];
    const allUsns = [];
    for (const item of linkedAchievements) {
      if (Array.isArray(item.members) && item.members.length > 0) {
        for (const m of item.members) {
          if (m.name && !allNames.includes(m.name)) allNames.push(m.name);
          if (m.usn && !allUsns.includes(m.usn)) allUsns.push(m.usn);
        }
      } else {
        if (item.student_name && !allNames.includes(item.student_name)) allNames.push(item.student_name);
        if (item.student_usn && !allUsns.includes(item.student_usn)) allUsns.push(item.student_usn);
      }
    }
    const isSeededCaptionOnly =
      !hydratedEditData.studentUsn &&
      !hydratedEditData.position &&
      Boolean(hydratedEditData.studentName && hydratedEditData.title && hydratedEditData.studentName === hydratedEditData.title);

    if ((!hydratedEditData.studentName || isSeededCaptionOnly) && allNames.length > 0) {
      hydratedEditData.studentName = allNames.join(', ');
    }
    if (!hydratedEditData.studentUsn && allUsns.length > 0) {
      hydratedEditData.studentUsn = allUsns.join(', ');
    }
    if (!hydratedEditData.department) {
      const deptsJoined = Array.from(new Set(linkedAchievements.map((a) => a.student_dept).filter(Boolean))).join(', ');
      if (deptsJoined) hydratedEditData.department = deptsJoined;
    }
    if (!hydratedEditData.position) {
      const posJoined = Array.from(new Set(linkedAchievements.map((a) => a.position).filter(Boolean))).join(' • ');
      if (posJoined) hydratedEditData.position = posJoined;
    }
    if (!hydratedEditData.level) {
      const lvlJoined = Array.from(new Set(linkedAchievements.map((a) => a.level).filter(Boolean))).join(' • ');
      if (lvlJoined) hydratedEditData.level = lvlJoined;
    }
    if (!hydratedEditData.date && primary.achievement_date) {
      hydratedEditData.date = primary.achievement_date;
    }
    if (!hydratedEditData.type && primary.type) {
      hydratedEditData.type = primary.type;
    }
    if (!hydratedEditData.teamName && primary.team_name) {
      hydratedEditData.teamName = primary.team_name;
    }
  }

  if (poster.template_id && typeof db.getPosterTemplateById === 'function' && (!hydratedEditData.primaryColor || !hydratedEditData.congratsText)) {
    try {
      const rawTmpl = await db.getPosterTemplateById(poster.template_id);
      if (rawTmpl) {
        const tmpl = sanitizeTemplateDisplay(rawTmpl, posterIsDemo);
        const lc = tmpl.layout_config || {};
        const theme = tmpl.theme || lc._theme || {};
        if (!hydratedEditData.primaryColor && (theme.primaryColor || lc.primaryColor)) hydratedEditData.primaryColor = theme.primaryColor || lc.primaryColor;
        if (!hydratedEditData.accentColor && (theme.accentColor || lc.accentColor)) hydratedEditData.accentColor = theme.accentColor || lc.accentColor;
        if (!hydratedEditData.bgColor && (theme.bgColor || lc.bgColor)) hydratedEditData.bgColor = theme.bgColor || lc.bgColor;
        if (!hydratedEditData.textColor && (theme.textColor || lc.textColor)) hydratedEditData.textColor = theme.textColor || lc.textColor;
        if (!hydratedEditData.congratsText && lc.congratsText) hydratedEditData.congratsText = lc.congratsText;
        if (!hydratedEditData.subHeaderText && lc.subHeaderText) hydratedEditData.subHeaderText = lc.subHeaderText;
        if (!hydratedEditData.headerText && lc.headerText) hydratedEditData.headerText = lc.headerText;
      }
    } catch {
      // ignore template lookup failure
    }
  }

  return {
    ...poster,
    edit_data: hydratedEditData,
    achievement_ids: achievementIds,
    ...(linkedAchievements.length > 0 ? { linked_achievements: linkedAchievements } : {}),
    poster_url: posterUrl,
  };
}

const posterService = {
  async getTemplates(user = null) {
    const templates = await db.getPosterTemplates();
    if (!Array.isArray(templates)) return [];
    const scoped = !user
      ? templates
      : templates.filter((t) => resolveRecordDemoScope(t) === isDemoAccount(user));
    return scoped.map((t) => sanitizeTemplateDisplay(t));
  },

  async createTemplate(payload, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can create poster templates.');
    if (!payload?.template_name || !String(payload.template_name).trim()) {
      throw Object.assign(new Error('template_name is required.'), { statusCode: 400 });
    }
    const actorIsDemo = isDemoAccount(user);
    const created = await db.createPosterTemplate({
      template_name: String(payload.template_name).trim(),
      category: payload.category || 'General',
      theme: payload.theme || null,
      layout_config: {
        ...(payload.layout_config || {}),
        ...(actorIsDemo ? { _is_demo: true } : {}),
      },
      is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
      created_by: user.user_id,
      ...(actorIsDemo ? { is_demo: true } : {}),
    });
    return sanitizeTemplateDisplay(created, actorIsDemo);
  },

  async updateTemplate(templateId, payload, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can update poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
    assertSameDemoScope(existing, user, 'Access denied: Cannot modify templates from another environment.');
    const updates = {};
    if (payload.template_name !== undefined) {
      if (!String(payload.template_name).trim()) {
        throw Object.assign(new Error('template_name cannot be empty.'), { statusCode: 400 });
      }
      updates.template_name = String(payload.template_name).trim();
    }
    if (payload.category !== undefined) updates.category = payload.category;
    if (payload.theme !== undefined) updates.theme = payload.theme;
    if (payload.layout_config !== undefined) updates.layout_config = payload.layout_config;
    if (payload.is_active !== undefined) updates.is_active = Boolean(payload.is_active);

    const updated = await db.updatePosterTemplate(templateId, updates);
    return sanitizeTemplateDisplay(updated, isDemoAccount(user));
  },

  async toggleTemplateStatus(templateId, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can update poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
    assertSameDemoScope(existing, user, 'Access denied: Cannot modify templates from another environment.');
    const updated = await db.updatePosterTemplate(templateId, { is_active: !existing.is_active });
    return sanitizeTemplateDisplay(updated, isDemoAccount(user));
  },

  async deleteTemplate(templateId, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can delete poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
    assertSameDemoScope(existing, user, 'Access denied: Cannot delete templates from another environment.');
    return await db.deletePosterTemplate(templateId);
  },

  async getPosters(filters = {}, user) {
    if (!user || !user.role) {
      throw Object.assign(new Error('Authentication required to access posters.'), { statusCode: 401 });
    }

    const { achievement_id: requestedAchievementId, ...dbFilters } = filters || {};
    const list = await db.getPosters(dbFilters);
    const context = {
      achievementsById: new Map(),
      usersById: new Map(),
    };
    if (normalizeRole(user.role) === ROLES.COORDINATOR) {
      context.coordinatorCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (context.coordinatorCatIds.length === 0) return [];
    }

    const visible = [];
    for (const p of list || []) {
      const linkedIds = await getPosterLinkedAchievementIds(p);
      if (requestedAchievementId && !linkedIds.includes(Number(requestedAchievementId))) {
        continue;
      }
      const allowed = await canUserAccessPoster(p, user, { ...context, linkedIds });
      if (allowed) {
        visible.push(await enrichPoster(p, linkedIds, context));
      }
    }
    return visible;
  },

  async getPosterById(posterId, user) {
    if (!user || !user.role) {
      throw Object.assign(new Error('Authentication required to access posters.'), { statusCode: 401 });
    }

    const poster = await db.getPosterById(posterId);
    if (!poster) {
      throw Object.assign(
        new Error(`Poster with ID ${posterId} not found.`),
        { statusCode: 404 }
      );
    }

    const linkedIds = await getPosterLinkedAchievementIds(poster);
    await assertCanAccessPoster(poster, user, undefined, { linkedIds });
    return await enrichPoster(poster, linkedIds, {});
  },

  async savePoster(posterData, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can create or edit posters.');

    let coordinatorCatIds = null;
    if (normalizeRole(user.role) === ROLES.COORDINATOR) {
      coordinatorCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (coordinatorCatIds.length === 0) {
        throw Object.assign(
          new Error('Unauthorized: Coordinator has no assigned category.'),
          { statusCode: 403 }
        );
      }
      if (posterData.poster_id) {
        const existingPoster = await db.getPosterById(posterData.poster_id);
        if (!existingPoster) {
          throw Object.assign(new Error(`Poster with ID ${posterData.poster_id} not found.`), { statusCode: 404 });
        }
        await assertCanAccessPoster(
          existingPoster,
          user,
          'Unauthorized: Poster is outside your assigned category.',
          { coordinatorCatIds }
        );
      }
    } else if (posterData.poster_id) {
      const existingPoster = await db.getPosterById(posterData.poster_id);
      if (!existingPoster) {
        throw Object.assign(new Error(`Poster with ID ${posterData.poster_id} not found.`), { statusCode: 404 });
      }
      await assertCanAccessPoster(existingPoster, user, 'Access denied: Cannot modify posters from another environment.');
    }

    const rawIds = Array.isArray(posterData.achievement_ids) ? posterData.achievement_ids : [];
    const normalizedIds = [];
    for (const id of [posterData.achievement_id, ...rawIds]) {
      if (id !== undefined && id !== null && id !== '') {
        const num = Number(id);
        if (!Number.isNaN(num) && !normalizedIds.includes(num)) {
          normalizedIds.push(num);
        }
      }
    }

    // Verify all linked achievements exist, belong to coordinator category (if Coordinator), and are VERIFIED
    for (const achId of normalizedIds) {
      const ach = await db.getAchievementById(achId);
      if (!ach) {
        throw Object.assign(
          new Error(`Linked achievement with ID ${achId} does not exist.`),
          { statusCode: 404 }
        );
      }
      let achOwnerMap = null;
      if (typeof ach.is_demo !== 'boolean' && ach.student_id && db.getUserById) {
        const owner = await db.getUserById(ach.student_id);
        if (owner) achOwnerMap = new Map([[Number(owner.user_id), owner]]);
      }
      assertSameDemoScope(ach, user, 'Access denied: Cannot link achievements from another environment to a poster.', achOwnerMap);
      if (normalizeRole(user.role) === ROLES.COORDINATOR) {
        const catId = resolveCategoryId(ach.category_id ?? ach.category);
        if (!coordinatorCatIds.includes(catId)) {
          throw Object.assign(
            new Error('Unauthorized: Coordinators can only generate posters for achievements in their assigned category.'),
            { statusCode: 403 }
          );
        }
      }
      if (ach.status !== STATUS.VERIFIED) {
        throw Object.assign(
          new Error(`Cannot generate poster for achievement ${achId}. Status is '${ach.status}'. Only 'Verified' achievements can be featured on posters.`),
          { statusCode: 409 }
        );
      }
    }

    const actorIsDemo = isDemoAccount(user);
    const sanitizedEditData = sanitizeDemoPosterEditData(posterData.edit_data || {}, actorIsDemo);
    const primaryAchievementId = normalizedIds[0] || null;
    let savedPoster;

    if (posterData.poster_id) {
      savedPoster = await db.updatePoster(posterData.poster_id, {
        edit_data:      sanitizedEditData,
        poster_file_id: posterData.poster_file_id || null,
        template_id:    posterData.template_id,
      });
    } else {
      savedPoster = await db.createPoster({
        achievement_id: primaryAchievementId,
        template_id:    posterData.template_id || 1,
        generated_by:   user.user_id,
        edit_data:      sanitizedEditData,
        poster_file_id: posterData.poster_file_id || null,
        ...(isDemoAccount(user) ? { is_demo: true } : {}),
      });
    }

    if (savedPoster?.poster_id && normalizedIds.length > 0 && db.linkPosterAchievement) {
      try {
        if (posterData.poster_id && db.unlinkPosterAchievements) {
          await db.unlinkPosterAchievements(savedPoster.poster_id);
        }
        for (const achId of normalizedIds) {
          await db.linkPosterAchievement(savedPoster.poster_id, achId);
        }
      } catch (e) {
        logger.warn(`Failed syncing poster_achievements for poster ${savedPoster.poster_id}:`, e.message);
      }
    }

    return {
      ...savedPoster,
      achievement_ids: normalizedIds.length > 0 ? normalizedIds : (savedPoster?.achievement_id ? [savedPoster.achievement_id] : []),
    };
  },

  canUserAccessPoster,

  /**
   * Publish or unpublish a poster.
   * Only Coordinator or Admin can publish.
   */
  async publishPoster(posterId, isPublished, user) {
    const userRole = normalizeRole(user?.role);
    if (userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only Coordinators and Administrators can publish posters.'),
        { statusCode: 403 }
      );
    }

    const poster = await db.getPosterById(posterId);
    if (!poster) {
      throw Object.assign(
        new Error(`Poster with ID ${posterId} not found.`),
        { statusCode: 404 }
      );
    }

    await assertCanAccessPoster(poster, user, 'Unauthorized: Poster is outside your assigned category.');

    // Can only publish if poster has a file
    if (isPublished && !poster.poster_file_id) {
      throw Object.assign(
        new Error('Cannot publish a poster without an uploaded poster file.'),
        { statusCode: 400 }
      );
    }

    return await db.updatePoster(posterId, { is_published: isPublished });
  },

  /**
   * Delete a poster.
   * Only Coordinator or Admin can delete.
   */
  async deletePoster(posterId, user) {
    const userRole = normalizeRole(user?.role);
    if (userRole !== ROLES.COORDINATOR && userRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only Coordinators and Administrators can delete posters.'),
        { statusCode: 403 }
      );
    }

    const poster = await db.getPosterById(posterId);
    if (!poster) {
      throw Object.assign(
        new Error(`Poster with ID ${posterId} not found.`),
        { statusCode: 404 }
      );
    }

    await assertCanAccessPoster(poster, user, 'Unauthorized: Poster is outside your assigned category.');

    return await db.deletePoster(posterId);
  },
};

module.exports = posterService;
