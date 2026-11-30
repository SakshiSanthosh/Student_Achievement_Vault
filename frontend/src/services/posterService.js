import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_POSTERS, COORDINATOR_NAME } from '../data/mockData';
import { apiClient } from './apiClient';

export const posterService = {
  getPosters: () => {
    // Sync with live backend posters
    apiClient.get('/posters').then((serverPosters) => {
      if (Array.isArray(serverPosters)) {
        saveToStorage(STORAGE_KEYS.POSTERS, serverPosters);
      }
    }).catch(() => {});

    let posters = getFromStorage(STORAGE_KEYS.POSTERS, null);
    let changed = false;
    if (posters === null) {
      posters = [...INITIAL_POSTERS];
      changed = true;
    }
    posters = posters.map(p => {
      if (p.faculty_name === 'Prof. Sandesh Kumar' || p.generated_by === 'USR_FAC_01') {
        if (p.faculty_name !== COORDINATOR_NAME) {
          changed = true;
          return { ...p, faculty_name: COORDINATOR_NAME };
        }
      }
      return p;
    });
    if (changed) {
      saveToStorage(STORAGE_KEYS.POSTERS, posters);
    }
    return posters;
  },

  getPosterById: (posterId) => {
    const list = posterService.getPosters();
    return list.find(p => p.poster_id === posterId || String(p.poster_id) === String(posterId)) || null;
  },

  getPosterByAchievementId: (achievementId) => {
    const list = posterService.getPosters();
    return list.find(p => p.achievement_id === achievementId || String(p.achievement_id) === String(achievementId)) || null;
  },

  savePoster: (posterData, facultyUser) => {
    const list = posterService.getPosters();
    const now = new Date().toISOString();

    // Trigger live API save
    if (posterData.poster_id && !String(posterData.poster_id).startsWith('PST_')) {
      apiClient.put(`/posters/${posterData.poster_id}`, posterData).catch(err => {
        console.warn('Live poster update notice:', err.message);
      });
    } else {
      apiClient.post('/posters', posterData).catch(err => {
        console.warn('Live poster create notice:', err.message);
      });
    }

    if (posterData.poster_id) {
      // Update existing
      const updated = list.map(p => {
        if (p.poster_id === posterData.poster_id) {
          return {
            ...p,
            ...posterData,
            last_edited_at: now,
          };
        }
        return p;
      });
      saveToStorage(STORAGE_KEYS.POSTERS, updated);
      return updated.find(p => p.poster_id === posterData.poster_id);
    } else {
      // Create new
      const newPoster = {
        poster_id: `PST_${Date.now()}`,
        achievement_id: posterData.achievement_id,
        template_id: posterData.template_id,
        generated_by: facultyUser.user_id,
        faculty_name: facultyUser.name,
        edit_data: posterData.edit_data,
        poster_url: posterData.poster_url || null,
        generated_at: now,
        last_edited_at: now,
      };
      const updated = [newPoster, ...list];
      saveToStorage(STORAGE_KEYS.POSTERS, updated);
      return newPoster;
    }
  },

  deletePoster: (posterId) => {
    // Sync deletion to live backend
    if (!String(posterId).startsWith('PST_')) {
      apiClient.delete(`/posters/${posterId}`).catch(err => {
        console.warn('Live poster delete notice:', err.message);
      });
    }

    const list = posterService.getPosters();
    const updated = list.filter(p => p.poster_id !== posterId && String(p.poster_id) !== String(posterId));
    saveToStorage(STORAGE_KEYS.POSTERS, updated);
    return true;
  },
};
