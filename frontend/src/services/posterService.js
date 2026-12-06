import { apiClient } from './apiClient';
import { dataUriToFile } from './shareService';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

export const posterService = {
  getPosters: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.achievement_id) params.set('achievement_id', String(filters.achievement_id));
    if (filters.generated_by) params.set('generated_by', String(filters.generated_by));
    const qs = params.toString();
    const list = await apiClient.get(`/posters${qs ? `?${qs}` : ''}`);
    return Array.isArray(list) ? list : [];
  },

  getPosterById: async (posterId) => {
    return await apiClient.get(`/posters/${posterId}`);
  },

  getPublicPosterById: async (posterId) => {
    return await apiClient.get(`/posters/public/${posterId}`);
  },

  getPosterByAchievementId: async (achievementId) => {
    const list = await posterService.getPosters({ achievement_id: achievementId });
    return list[0] || null;
  },

  savePoster: async (posterData) => {
    const payload = {
      achievement_id: posterData.achievement_id ? Number(posterData.achievement_id) : null,
      achievement_ids: Array.isArray(posterData.achievement_ids)
        ? posterData.achievement_ids.map(Number).filter((n) => !Number.isNaN(n))
        : undefined,
      template_id: posterData.template_id ? Number(posterData.template_id) : 1,
      edit_data: posterData.edit_data || {},
      poster_file_id: posterData.poster_file_id || null,
    };

    const saved = posterData.poster_id
      ? await apiClient.put(`/posters/${posterData.poster_id}`, payload)
      : await apiClient.post('/posters', payload);

    let finalPoster = saved;

    // Upload generated poster PNG to Supabase Storage if data-URI was produced by canvas
    if (saved?.poster_id && posterData.poster_url && String(posterData.poster_url).startsWith('data:image/')) {
      try {
        const posterFile = dataUriToFile(posterData.poster_url, `SMVITM_Poster_${saved.poster_id}.png`);
        if (posterFile) {
          const uploadRes = await apiClient.uploadFile(`/files/poster/${saved.poster_id}`, posterFile);
          if (uploadRes?.fileId) {
            finalPoster = {
              ...saved,
              poster_file_id: uploadRes.fileId,
              poster_url: uploadRes.signedUrl || uploadRes.publicUrl || posterData.poster_url,
            };
          }
          // Publish automatically so share links are viewable
          await apiClient.put(`/posters/${saved.poster_id}/publish`, { is_published: true }).catch(() => {});
        }
      } catch (uploadErr) {
        console.warn('Poster image upload notice:', uploadErr.message);
      }
    }

    notifyUpdate();
    return {
      ...finalPoster,
      poster_url: finalPoster?.poster_url || posterData.poster_url || null,
    };
  },

  publishPoster: async (posterId, isPublished = true) => {
    const res = await apiClient.put(`/posters/${posterId}/publish`, { is_published: isPublished });
    notifyUpdate();
    return res;
  },

  deletePoster: async (posterId) => {
    const res = await apiClient.delete(`/posters/${posterId}`);
    notifyUpdate();
    return res;
  },
};
