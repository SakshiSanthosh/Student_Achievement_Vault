import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_USERS, HOD_NAME, COORDINATOR_NAME, ADMIN_NAME, createAvatarSvg } from '../data/mockData';

export const userService = {
  getUsers: () => {
    let users = getFromStorage(STORAGE_KEYS.USERS, INITIAL_USERS);
    let changed = false;

    // Check if any initial user is missing
    INITIAL_USERS.forEach(initUser => {
      if (!users.some(u => u.user_id === initUser.user_id)) {
        users.push(initUser);
        changed = true;
      }
    });

    // Check if USR_FAC_01 needs name/photo update to Dr. Renita Sharon Monis
    users = users.map(u => {
      if (u.user_id === 'USR_FAC_01' || u.email === 'faculty@sode-edu.in' || u.email === 'coordinator@sode-edu.in') {
        if (u.name !== COORDINATOR_NAME || u.email !== 'coordinator@sode-edu.in') {
          changed = true;
          return {
            ...u,
            name: COORDINATOR_NAME,
            email: 'coordinator@sode-edu.in',
            photo_url: createAvatarSvg(COORDINATOR_NAME, '#8B1A3A'),
          };
        }
      }
      if (u.user_id === 'USR_ADM_01' || u.email === 'admin@sode-edu.in') {
        if (u.name !== ADMIN_NAME) {
          changed = true;
          return {
            ...u,
            name: ADMIN_NAME,
            photo_url: createAvatarSvg(ADMIN_NAME, '#5C1227'),
          };
        }
      }
      if (u.role === 'HOD' && u.name !== HOD_NAME) {
        changed = true;
        return {
          ...u,
          name: HOD_NAME,
          photo_url: createAvatarSvg(HOD_NAME, '#0B2545'),
        };
      }
      return u;
    });

    if (changed) {
      saveToStorage(STORAGE_KEYS.USERS, users);
      const currentUser = getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
      if (currentUser) {
        const matching = users.find(u => u.user_id === currentUser.user_id);
        if (matching && matching.name !== currentUser.name) {
          saveToStorage(STORAGE_KEYS.CURRENT_USER, matching);
        }
      }
    }

    return users;
  },

  getUserById: (userId) => {
    const users = userService.getUsers();
    return users.find(u => u.user_id === userId) || null;
  },

  createUser: (userData) => {
    const users = userService.getUsers();
    const newUser = {
      user_id: `USR_${Date.now()}`,
      created_at: new Date().toISOString(),
      is_active: true,
      ...userData,
    };
    const updated = [newUser, ...users];
    saveToStorage(STORAGE_KEYS.USERS, updated);
    return newUser;
  },

  updateUser: (userId, updates) => {
    const users = userService.getUsers();
    const updated = users.map(u => (u.user_id === userId ? { ...u, ...updates } : u));
    saveToStorage(STORAGE_KEYS.USERS, updated);

    // If current logged-in user is updated, update session too
    const currentUser = getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    if (currentUser && currentUser.user_id === userId) {
      saveToStorage(STORAGE_KEYS.CURRENT_USER, { ...currentUser, ...updates });
    }
    return updated.find(u => u.user_id === userId);
  },

  toggleUserStatus: (userId) => {
    const users = userService.getUsers();
    const updated = users.map(u => {
      if (u.user_id === userId) {
        return { ...u, is_active: !u.is_active };
      }
      return u;
    });
    saveToStorage(STORAGE_KEYS.USERS, updated);
    return updated.find(u => u.user_id === userId);
  },

  adminResetPassword: (userId, newPassword = 'Password@123') => {
    const users = userService.getUsers();
    const user = users.find(u => u.user_id === userId);
    if (!user) throw new Error('User not found');
    
    // Store simulated reset flag/password
    const updated = users.map(u => (u.user_id === userId ? { ...u, password: newPassword, passwordResetAt: new Date().toISOString() } : u));
    saveToStorage(STORAGE_KEYS.USERS, updated);
    return { success: true, message: `Password reset to: ${newPassword}` };
  },
};
