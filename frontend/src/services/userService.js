import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { apiClient } from './apiClient';
import { sanitizeImageUrl } from '../utils/authSessionHelpers';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

function normalizeUser(u) {
  if (!u) return u;
  const resolvedDepartment = u.department || u.dept_name || null;
  return {
    ...u,
    is_demo: typeof u.is_demo === 'boolean' ? u.is_demo : Boolean(u.is_demo),
    role: u.role ? String(u.role).toUpperCase() : 'STUDENT',
    department: resolvedDepartment,
    dept_name: u.dept_name || resolvedDepartment,
    photo_url: sanitizeImageUrl(u.photo_url),
  };
}

export const userService = {
  getUsers: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.role) params.set('role', filters.role);
    if (filters.is_active !== undefined) params.set('is_active', String(filters.is_active));
    if (filters.dept_id) params.set('dept_id', String(filters.dept_id));
    const qs = params.toString();
    const serverUsers = await apiClient.get(`/users${qs ? `?${qs}` : ''}`);
    return Array.isArray(serverUsers) ? serverUsers.map(normalizeUser) : [];
  },

  getUserById: async (userId) => {
    const u = await apiClient.get(`/users/${userId}`);
    return normalizeUser(u);
  },

  getDepartments: async () => {
    const list = await apiClient.get('/departments');
    return Array.isArray(list) ? list : [];
  },

  createDepartment: async (deptName) => {
    const created = await apiClient.post('/departments', { dept_name: deptName });
    notifyUpdate();
    return created;
  },

  updateDepartment: async (deptId, deptName) => {
    const updated = await apiClient.put(`/departments/${deptId}`, { dept_name: deptName });
    notifyUpdate();
    return updated;
  },

  getCategories: async () => {
    const list = await apiClient.get('/categories');
    return Array.isArray(list) ? list : [];
  },

  createUser: async (userData) => {
    const serverUser = await apiClient.post('/users', userData);
    const mapped = normalizeUser(serverUser);
    notifyUpdate();
    return mapped;
  },

  updateUser: async (userId, updates) => {
    const serverUser = await apiClient.put(`/users/${userId}`, updates);
    const mapped = normalizeUser(serverUser);

    const currentUser = getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    if (currentUser && Number(currentUser.user_id) === Number(userId)) {
      saveToStorage(STORAGE_KEYS.CURRENT_USER, { ...currentUser, ...mapped });
    }
    notifyUpdate();
    return mapped;
  },

  toggleUserStatus: async (userId) => {
    const serverUser = await apiClient.patch(`/users/${userId}/status`);
    const mapped = normalizeUser(serverUser);
    notifyUpdate();
    return mapped;
  },

  adminResetPassword: async (userId, newPassword = 'Password@123') => {
    const res = await apiClient.patch(`/users/${userId}/reset-password`, {
      new_password: newPassword,
    });
    return { success: true, message: res?.message || `Password reset to: ${newPassword}` };
  },

  getCoordinatorCategories: async () => {
    const list = await apiClient.get('/coordinator/categories');
    return Array.isArray(list) ? list : [];
  },

  getEligibleCoordinators: async () => {
    const list = await apiClient.get('/coordinator/eligible-users');
    return Array.isArray(list) ? list : [];
  },

  assignCoordinatorCategory: async (categoryId, coordinatorId) => {
    const res = await apiClient.post('/coordinator/categories', {
      category_id: Number(categoryId),
      coordinator_id: Number(coordinatorId),
    });
    notifyUpdate();
    return res;
  },

  removeCoordinatorAssignment: async (categoryId) => {
    const res = await apiClient.delete(`/coordinator/categories/${categoryId}`);
    notifyUpdate();
    return res;
  },
};
