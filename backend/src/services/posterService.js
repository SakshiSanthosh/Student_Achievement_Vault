'use strict';

const db = require('../integrations/supabase/db');
const { ROLES } = require('../constants/roles');
const { STATUS } = require('../constants/status');

const posterService = {
  async getTemplates() {
    return await db.getPosterTemplates();
  },

  async getPosters(filters = {}) {
    return await db.getPosters(filters);
  },

  async getPosterById(posterId) {
    const poster = await db.getPosterById(posterId);
    if (!poster) {
      throw Object.assign(
        new Error(`Poster with ID ${posterId} not found.`),
        { statusCode: 404 }
      );
    }
    return poster;
  },

  async savePoster(posterData, user) {
    if (user.role !== ROLES.COORDINATOR && user.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only Coordinators and Administrators can create or edit posters.'),
        { statusCode: 403 }
      );
    }

    // Verify linked achievement is VERIFIED
    if (posterData.achievement_id) {
      const ach = await db.getAchievementById(posterData.achievement_id);
      if (!ach) {
        throw Object.assign(
          new Error(`Linked achievement with ID ${posterData.achievement_id} does not exist.`),
          { statusCode: 404 }
        );
      }
      if (ach.status !== STATUS.VERIFIED) {
        throw Object.assign(
          new Error(`Cannot generate poster for achievement ${posterData.achievement_id}. Status is '${ach.status}'. Only 'Verified' achievements can be featured on posters.`),
          { statusCode: 409 }
        );
      }
    }

    if (posterData.poster_id) {
      return await db.updatePoster(posterData.poster_id, {
        edit_data:      posterData.edit_data,
        poster_file_id: posterData.poster_file_id || null,
        template_id:    posterData.template_id,
      });
    } else {
      return await db.createPoster({
        achievement_id: posterData.achievement_id || null,
        template_id:    posterData.template_id || 1,
        generated_by:   user.user_id,
        edit_data:      posterData.edit_data || {},
        poster_file_id: posterData.poster_file_id || null,
      });
    }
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
