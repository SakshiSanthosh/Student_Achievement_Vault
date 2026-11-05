// LocalStorage persistence and event bus for mock backend simulation

export const STORAGE_KEYS = {
  USERS: 'smvitm_vault_users',
  CURRENT_USER: 'smvitm_vault_current_user',
  ACHIEVEMENTS: 'smvitm_vault_achievements',
  VERIFICATIONS: 'smvitm_vault_verifications',
  TEMPLATES: 'smvitm_vault_templates',
  POSTERS: 'smvitm_vault_posters',
  REPORTS: 'smvitm_vault_reports',
  DEPARTMENTS: 'smvitm_vault_departments',
  CATEGORIES: 'smvitm_vault_categories',
};

export const getFromStorage = (key, defaultVal) => {
  try {
    const item = localStorage.getItem(key);
    if (!item) {
      if (defaultVal !== undefined) {
        saveToStorage(key, defaultVal);
      }
      return defaultVal;
    }
    return JSON.parse(item);
  } catch (err) {
    console.error(`Error reading ${key} from storage:`, err);
    return defaultVal;
  }
};

export const saveToStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    // Dispatch custom event for real-time reactivity within the same window
    window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key, value } }));
  } catch (err) {
    console.error(`Error saving ${key} to storage:`, err);
  }
};
