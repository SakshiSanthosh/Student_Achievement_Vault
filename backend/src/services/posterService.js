'use strict';

const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES } = require('../constants/roles');
const { STATUS } = require('../constants/status');
const logger = require('../utils/logger');

function assertCoordinatorOrAdmin(user, message) {
  if (!user || (user.role !== ROLES.COORDINATOR && user.role !== ROLES.ADMIN)) {
    throw Object.assign(new Error(message), { statusCode: 403 });
  }
}

async function enrichPoster(poster) {
  if (!poster) return null;

  let achievementIds = [];
  if (db.getPosterAchievements) {
    try {
      const links = await db.getPosterAchievements(poster.poster_id);
      if (Array.isArray(links)) {
        achievementIds = links.map((l) => l.achievement_id).filter(Boolean);
      }
    } catch (e) {
      logger.warn(`Failed loading poster_achievements for poster ${poster.poster_id}:`, e.message);
    }
  }
  if (poster.achievement_id && !achievementIds.includes(poster.achievement_id)) {
    achievementIds = [poster.achievement_id, ...achievementIds];
  }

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

  async getPosters(filters = {}) {
    const list = await db.getPosters(filters);
    return await Promise.all((list || []).map((p) => enrichPoster(p)));
  },

  async getPosterById(posterId) {
    const poster = await db.getPosterById(posterId);
    if (!poster) {
      throw Object.assign(
        new Error(`Poster with ID ${posterId} not found.`),
        { statusCode: 404 }
      );
    }
    return await enrichPoster(poster);
  },

  async savePoster(posterData, user) {
    assertCoordinatorOrAdmin(user, 'Unauthorized: Only Coordinators and Administrators can create or edit posters.');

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

    // Verify all linked achievements exist and are VERIFIED
    for (const achId of normalizedIds) {
      const ach = await db.getAchievementById(achId);
      if (!ach) {
        throw Object.assign(
          new Error(`Linked achievement with ID ${achId} does not exist.`),
          { statusCode: 404 }
        );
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

  /**
   * Publish or unpublish a poster.
   * Only Coordinator or Admin can publish.
   */
  async publishPoster(posterId, isPublished, user) {
    if (user.role !== ROLES.COORDINATOR && user.role !== ROLES.ADMIN) {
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
    if (user.role !== ROLES.COORDINATOR && user.role !== ROLES.ADMIN) {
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

    return await db.deletePoster(posterId);
  },
};

module.exports = posterService;
