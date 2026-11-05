import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_POSTERS, COORDINATOR_NAME } from '../data/mockData';

export const posterService = {
  getPosters: () => {
    let posters = getFromStorage(STORAGE_KEYS.POSTERS, INITIAL_POSTERS);
    let changed = false;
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
    return list.find(p => p.poster_id === posterId) || null;
  },

  getPosterByAchievementId: (achievementId) => {
    const list = posterService.getPosters();
    return list.find(p => p.achievement_id === achievementId) || null;
  },

  savePoster: (posterData, facultyUser) => {
    const list = posterService.getPosters();
    const now = new Date().toISOString();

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
    const list = posterService.getPosters();
    const updated = list.filter(p => p.poster_id !== posterId);
    saveToStorage(STORAGE_KEYS.POSTERS, updated);
    return true;
  },
};
