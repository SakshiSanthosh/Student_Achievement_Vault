const db = require('../integrations/supabase/db');
const { ROLES, normalizeRole } = require('../constants/roles');

const userService = {
  async getUsers(filters = {}) {
    return await db.getUsers(filters);
  },

  async getUserById(userId) {
    const user = await db.getUserById(userId);
    if (!user) throw new Error(`User with ID ${userId} not found.`);
    return user;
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
      throw new Error('Unauthorized: You can only update your own profile.');
    }

    // Role changes only permitted by Admin
    if (updates.role && actorUser.role !== ROLES.ADMIN) {
      delete updates.role;
    } else if (updates.role) {
      updates.role = normalizeRole(updates.role) || updates.role;
    }

    return await db.updateUser(userId, updates);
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
