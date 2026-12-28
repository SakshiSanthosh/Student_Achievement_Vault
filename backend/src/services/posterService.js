'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const { resolveCategoryId, resolveCoordinatorCategoryIds } = require('../constants/categories');
const logger = require('../utils/logger');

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

async function canUserAccessPoster(poster, user, context = {}) {
  const userRole = normalizeRole(user?.role);
  if (!poster || !user || !userRole) return false;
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

async function enrichPoster(poster, preloadedAchievementIds = null) {
  if (!poster) return null;

  const achievementIds = Array.isArray(preloadedAchievementIds)
    ? preloadedAchievementIds
    : await getPosterLinkedAchievementIds(poster);

  let posterUrl = poster.poster_url || null;
  if (!posterUrl && poster.poster_file_id) {
    posterUrl = await storageService.resolveAccessibleUrl(poster.poster_file_id, 86400);
  }

  return {
    ...poster,
    achievement_ids: achievementIds,
    poster_url: posterUrl,
  };
}

const posterService = {
  async getTemplates() {
    return await db.getPosterTemplates();
  },

  async createTemplate(payload, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can create poster templates.');
    if (!payload?.template_name || !String(payload.template_name).trim()) {
      throw Object.assign(new Error('template_name is required.'), { statusCode: 400 });
    }
    return await db.createPosterTemplate({
      template_name: String(payload.template_name).trim(),
      category: payload.category || 'General',
      theme: payload.theme || null,
      layout_config: payload.layout_config || {},
      is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
    });
  },

  async updateTemplate(templateId, payload, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can update poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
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

    return await db.updatePosterTemplate(templateId, updates);
  },

  async toggleTemplateStatus(templateId, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can update poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
    return await db.updatePosterTemplate(templateId, { is_active: !existing.is_active });
  },

  async deleteTemplate(templateId, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can delete poster templates.');
    const existing = db.getPosterTemplateById ? await db.getPosterTemplateById(templateId) : null;
    if (!existing) {
      throw Object.assign(new Error(`Poster template ${templateId} not found.`), { statusCode: 404 });
    }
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
        visible.push(await enrichPoster(p, linkedIds));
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
    return await enrichPoster(poster, linkedIds);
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

    const primaryAchievementId = normalizedIds[0] || null;
    let savedPoster;

    if (posterData.poster_id) {
      savedPoster = await db.updatePoster(posterData.poster_id, {
        edit_data:      posterData.edit_data,
        poster_file_id: posterData.poster_file_id || null,
        template_id:    posterData.template_id,
      });
    } else {
      savedPoster = await db.createPoster({
        achievement_id: primaryAchievementId,
        template_id:    posterData.template_id || 1,
        generated_by:   user.user_id,
        edit_data:      posterData.edit_data || {},
        poster_file_id: posterData.poster_file_id || null,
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
