const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');

async function attachPhotoUrl(user) {
  if (!user) return user;
  let resolved = null;
  if (user.photo_file_id && storageService?.resolveAccessibleUrl) {
    try {
      resolved = await storageService.resolveAccessibleUrl(user.photo_file_id, 3600);
    } catch {
      resolved = null;
    }
  }
  return {
    ...user,
    photo_url: resolved || user.photo_url || null,
  };
}

const userService = {
  async getUsers(filters = {}) {
    const list = await db.getUsers(filters);
    if (!Array.isArray(list)) return [];
    return await Promise.all(list.map(attachPhotoUrl));
  },

  async getUserById(userId) {
    const user = await db.getUserById(userId);
    if (!user) throw new Error(`User with ID ${userId} not found.`);
    return await attachPhotoUrl(user);
  },

  async createUser(userData, actorUser) {
    if (actorUser.role !== ROLES.ADMIN) {
      throw new Error('Unauthorized: Only administrators can provision user accounts.');
    }

    const normalizedRole = normalizeRole(userData.role) || ROLES.STUDENT;

    const payload = {
      name: userData.name.trim(),
      email: userData.email.trim().toLowerCase(),
      usn_or_emp_id: userData.usn_or_emp_id ? userData.usn_or_emp_id.trim().toUpperCase() : null,
      role: normalizedRole,
      dept_id: Number(userData.dept_id) || 1,
      year_of_study: userData.year_of_study ? Number(userData.year_of_study) : null,
      photo_file_id: userData.photo_file_id || null,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    return await db.createUser(payload);
  },

  async updateUser(userId, updates, actorUser) {
    // Permission check: Self-update or Admin
    if (actorUser.user_id !== Number(userId) && actorUser.role !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: You can only update your own profile.'),
        { statusCode: 403 }
      );
    }

    const sanitized = { ...updates };

    // Self-updates by non-admins are strictly restricted to safe profile fields
    if (actorUser.role !== ROLES.ADMIN) {
      const allowedSelfFields = ['name', 'photo_file_id', 'year_of_study'];
      for (const key of Object.keys(sanitized)) {
        if (!allowedSelfFields.includes(key)) {
          delete sanitized[key];
        }
      }
      if (sanitized.photo_file_id && storageService?.parseFileRef) {
        const parsedPhoto = storageService.parseFileRef(sanitized.photo_file_id);
        if (parsedPhoto) {
          const expectedPrefix = `students/profile_${actorUser.user_id}_`;
          if (
            parsedPhoto.bucket !== storageService.BUCKETS.PROFILE_PHOTOS ||
            !parsedPhoto.path.startsWith(expectedPrefix)
          ) {
            throw Object.assign(
              new Error('Forbidden: You may only attach your own uploaded profile photo.'),
              { statusCode: 403 }
            );
          }
        }
      }
    } else if (sanitized.role) {
      sanitized.role = normalizeRole(sanitized.role) || sanitized.role;
    }

    const updated = await db.updateUser(userId, sanitized);
    return await attachPhotoUrl(updated);
  },

  async toggleUserStatus(userId, actorUser) {
    if (actorUser.role !== ROLES.ADMIN) {
      throw new Error('Unauthorized: Only administrators can toggle account activation status.');
    }

    const targetUser = await db.getUserById(userId);
    if (!targetUser) throw new Error('User not found.');

    const newStatus = !targetUser.is_active;
    return await db.updateUser(userId, { is_active: newStatus });
  },
};

module.exports = userService;
