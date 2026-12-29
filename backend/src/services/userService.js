const db = require('../integrations/supabase/db');
const storageService = require('../integrations/supabase/storageService');
const { ROLES, normalizeRole } = require('../constants/roles');
const { enrichUserProfile, enrichUsersList } = require('../utils/userEnrichment');
const { isDemoAccount, assertSameDemoScope } = require('../utils/demoScope');

const userService = {
  async getUsers(filters = {}, actorUser = null) {
    const list = await db.getUsers(filters);
    if (!Array.isArray(list)) return [];
    const scoped = actorUser
      ? list.filter((u) => isDemoAccount(u) === isDemoAccount(actorUser))
      : list;
    return await enrichUsersList(scoped);
  },

  async getUserById(userId, actorUser = null) {
    const user = await db.getUserById(userId);
    if (!user) {
      throw Object.assign(new Error(`User with ID ${userId} not found.`), { statusCode: 404 });
    }

    if (actorUser) {
      assertSameDemoScope(
        user,
        actorUser,
        'Access denied: Cross-environment account access is prohibited.'
      );
    }

    const actorRole = actorUser ? normalizeRole(actorUser.role) : null;
    if (actorUser && actorRole !== ROLES.ADMIN && actorRole !== ROLES.COORDINATOR) {
      if (actorRole === ROLES.FACULTY) {
        throw Object.assign(
          new Error('Access denied: Faculty accounts do not have application access.'),
          { statusCode: 403 }
        );
      } else if (actorRole === ROLES.STUDENT) {
        const isSelf = Number(actorUser.user_id) === Number(user.user_id);
        const isActivePeerStudent = user.role === ROLES.STUDENT && user.is_active === true;
        if (!isSelf && !isActivePeerStudent) {
          throw Object.assign(
            new Error('Access denied: Students may only view active student profiles.'),
            { statusCode: 403 }
          );
        }
      } else if (actorRole === ROLES.HOD) {
        if (!actorUser.dept_id) {
          throw Object.assign(
            new Error(`Access denied: ${actorUser.role} account has no assigned department.`),
            { statusCode: 403 }
          );
        }
        const isSelf = Number(actorUser.user_id) === Number(user.user_id);
        if (!isSelf && Number(user.dept_id) !== Number(actorUser.dept_id)) {
          throw Object.assign(
            new Error('Access denied: You can only view users within your department.'),
            { statusCode: 403 }
          );
        }
      } else {
        throw Object.assign(
          new Error('Access denied: Unauthorized role.'),
          { statusCode: 403 }
        );
      }
    }

    return await enrichUserProfile(user);
  },

  async createUser(userData, actorUser) {
    if (normalizeRole(actorUser?.role) !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only administrators can provision user accounts.'),
        { statusCode: 403 }
      );
    }

    if (!userData || typeof userData.name !== 'string' || !userData.name.trim()) {
      throw Object.assign(new Error('Full name is required.'), { statusCode: 400 });
    }
    const normalizedEmail = typeof userData.email === 'string' ? userData.email.trim().toLowerCase() : '';
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw Object.assign(new Error('Valid institutional email address is required.'), { statusCode: 400 });
    }

    const normalizedRole = userData.role !== undefined ? normalizeRole(userData.role) : ROLES.STUDENT;
    if (!normalizedRole) {
      throw Object.assign(new Error(`Invalid role '${userData.role}'.`), { statusCode: 400 });
    }

    const deptId = userData.dept_id !== undefined ? Number(userData.dept_id) : 1;
    if (!Number.isInteger(deptId) || deptId <= 0) {
      throw Object.assign(new Error('Valid department ID is required.'), { statusCode: 400 });
    }

    let yearOfStudy = null;
    if (userData.year_of_study !== undefined && userData.year_of_study !== null && userData.year_of_study !== '') {
      const yr = Number(userData.year_of_study);
      if (!Number.isInteger(yr) || yr < 1 || yr > 4) {
        throw Object.assign(new Error('year_of_study must be an integer between 1 and 4.'), { statusCode: 400 });
      }
      yearOfStudy = yr;
    }

    const payload = {
      name: userData.name.trim(),
      email: normalizedEmail,
      usn_or_emp_id: userData.usn_or_emp_id ? String(userData.usn_or_emp_id).trim().toUpperCase() : null,
      role: normalizedRole,
      dept_id: deptId,
      year_of_study: yearOfStudy,
      photo_file_id: userData.photo_file_id || null,
      is_active: true,
      is_demo: isDemoAccount(actorUser),
      created_at: new Date().toISOString(),
    };

    const created = await db.createUser(payload);
    return await enrichUserProfile(created);
  },

  async updateUser(userId, updates, actorUser) {
    const actorRole = normalizeRole(actorUser?.role);
    // Permission check: Self-update or Admin
    if (Number(actorUser?.user_id) !== Number(userId) && actorRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: You can only update your own profile.'),
        { statusCode: 403 }
      );
    }

    if (actorUser && typeof db.getUserById === 'function') {
      const targetUser = await db.getUserById(userId);
      if (targetUser) {
        assertSameDemoScope(
          targetUser,
          actorUser,
          'Access denied: You cannot modify accounts from another environment.'
        );
      }
    }

    const sanitized = { ...(updates || {}) };
    delete sanitized.is_demo;
    if (sanitized.name !== undefined) {
      if (typeof sanitized.name !== 'string' || !sanitized.name.trim()) {
        throw Object.assign(new Error('Name cannot be empty.'), { statusCode: 400 });
      }
      sanitized.name = sanitized.name.trim();
    }

    if (sanitized.year_of_study !== undefined && sanitized.year_of_study !== null && sanitized.year_of_study !== '') {
      const yr = Number(sanitized.year_of_study);
      if (!Number.isInteger(yr) || yr < 1 || yr > 4) {
        throw Object.assign(new Error('year_of_study must be an integer between 1 and 4.'), { statusCode: 400 });
      }
      sanitized.year_of_study = yr;
    }

    // Self-updates by non-admins are strictly restricted to safe profile fields
    if (actorRole !== ROLES.ADMIN) {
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
    } else {
      if (sanitized.role !== undefined) {
        const canonical = normalizeRole(sanitized.role);
        if (!canonical) {
          throw Object.assign(new Error(`Invalid role '${sanitized.role}'.`), { statusCode: 400 });
        }
        sanitized.role = canonical;
      }
      if (sanitized.dept_id !== undefined) {
        const deptId = Number(sanitized.dept_id);
        if (!Number.isInteger(deptId) || deptId <= 0) {
          throw Object.assign(new Error('Valid department ID is required.'), { statusCode: 400 });
        }
        sanitized.dept_id = deptId;
      }
    }

    const updated = await db.updateUser(userId, sanitized);
    return await enrichUserProfile(updated);
  },

  async toggleUserStatus(userId, actorUser) {
    if (normalizeRole(actorUser?.role) !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Unauthorized: Only administrators can toggle account activation status.'),
        { statusCode: 403 }
      );
    }

    const targetUser = await db.getUserById(userId);
    if (!targetUser) {
      throw Object.assign(new Error('User not found.'), { statusCode: 404 });
    }
    assertSameDemoScope(
      targetUser,
      actorUser,
      'Access denied: You cannot modify activation status for accounts in another environment.'
    );

    const newStatus = !targetUser.is_active;
    return await db.updateUser(userId, { is_active: newStatus });
  },
};

module.exports = userService;
