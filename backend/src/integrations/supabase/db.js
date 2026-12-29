const { supabase, supabaseAdmin } = require('./client');
const logger = require('../../utils/logger');

// Select active client (Admin client preferred for server operations to avoid RLS lookup deadlocks)
const client = () => supabaseAdmin || supabase;

const USER_BASE_COLUMNS = 'user_id, auth_id, usn_or_emp_id, name, email, role, dept_id, year_of_study, photo_file_id, is_active, created_at, legacy_student_id';
const USER_FULL_COLUMNS = `${USER_BASE_COLUMNS}, approval_status, approved_by, approved_at, rejection_reason`;
const USER_WITH_DEPT_BASE_COLUMNS = `${USER_BASE_COLUMNS}, departments(dept_id, dept_name)`;
const USER_WITH_DEPT_FULL_COLUMNS = `${USER_FULL_COLUMNS}, departments(dept_id, dept_name)`;

function isMissingApprovalColumnError(error) {
  return Boolean(
    error &&
    (error.code === '42703' || error.code === 'PGRST204' ||
      /approval_status|approved_by|approved_at|rejection_reason/i.test(error.message || ''))
  );
}

function isMissingDemoColumnError(error) {
  return Boolean(
    error &&
    (error.code === '42703' || error.code === 'PGRST204') &&
    /is_demo/i.test(error.message || '')
  );
}

function stripDemoColumns(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const { is_demo: _omittedDemo, ...rest } = payload;
  return rest;
}

function isMissingDepartmentJoinError(error) {
  return Boolean(
    error &&
    (error.code === 'PGRST200' ||
      /could not find a relationship.*departments|departments/i.test(error.message || ''))
  );
}

function normalizeUserDepartmentRow(row) {
  if (!row || typeof row !== 'object') return row;
  const { departments: deptJoin, ...rest } = row;
  const deptName = deptJoin?.dept_name || rest.dept_name || rest.department || null;
  return {
    ...rest,
    dept_name: deptName,
    department: deptName,
  };
}

async function runUserSelectWithFallbacks(executeQuery) {
  const tryWithDemoFlag = async (cols, supportsApprovalStatus) => {
    let res = await executeQuery(`${cols}, is_demo`, supportsApprovalStatus, true);
    if (isMissingDemoColumnError(res.error)) {
      res = await executeQuery(cols, supportsApprovalStatus, false);
    }
    return res;
  };

  let res = await tryWithDemoFlag(USER_WITH_DEPT_FULL_COLUMNS, true);
  if (isMissingApprovalColumnError(res.error)) {
    res = await tryWithDemoFlag(USER_WITH_DEPT_BASE_COLUMNS, false);
  }
  if (isMissingDepartmentJoinError(res.error)) {
    res = await tryWithDemoFlag(USER_FULL_COLUMNS, true);
    if (isMissingApprovalColumnError(res.error)) {
      res = await tryWithDemoFlag(USER_BASE_COLUMNS, false);
    }
  }
  return res;
}

const db = {
  // =========================================================================
  // USERS
  // =========================================================================
  async getUserByAuthId(authId) {
    if (!client()) return null;
    const { data, error } = await runUserSelectWithFallbacks((cols) =>
      client().from('users').select(cols).eq('auth_id', authId).maybeSingle()
    );

    if (error) {
      logger.error('Error fetching user by auth_id', error);
      throw error;
    }
    return normalizeUserDepartmentRow(data);
  },

  async getUserByEmail(email) {
    if (!client()) return null;
    const normalized = email.trim().toLowerCase();
    const { data, error } = await runUserSelectWithFallbacks((cols) =>
      client().from('users').select(cols).ilike('email', normalized).maybeSingle()
    );

    if (error) {
      logger.error('Error fetching user by email', error);
      throw error;
    }
    return normalizeUserDepartmentRow(data);
  },

  async getUserByUsn(usn) {
    if (!client()) return null;
    const normalized = usn.trim().toUpperCase();
    const { data, error } = await runUserSelectWithFallbacks((cols) =>
      client().from('users').select(cols).ilike('usn_or_emp_id', normalized).maybeSingle()
    );

    if (error) {
      logger.error('Error fetching user by usn', error);
      throw error;
    }
    return normalizeUserDepartmentRow(data);
  },

  async getUserById(userId) {
    if (!client()) return null;
    const { data, error } = await runUserSelectWithFallbacks((cols) =>
      client().from('users').select(cols).eq('user_id', userId).maybeSingle()
    );

    if (error) {
      logger.error('Error fetching user by user_id', error);
      throw error;
    }
    return normalizeUserDepartmentRow(data);
  },

  async getUsers(filters = {}) {
    if (!client()) return [];
    const { data, error } = await runUserSelectWithFallbacks(async (cols, supportsApprovalStatus, supportsDemoCol) => {
      let query = client().from('users').select(cols);
      if (filters.role) query = query.eq('role', filters.role);
      if (filters.is_active !== undefined) query = query.eq('is_active', filters.is_active);
      if (filters.dept_id) query = query.eq('dept_id', filters.dept_id);
      if (typeof filters.is_demo === 'boolean' && supportsDemoCol) {
        query = query.eq('is_demo', filters.is_demo);
      }
      if (filters.approval_status && supportsApprovalStatus) {
        query = query.eq('approval_status', filters.approval_status);
      }
      return await query.order('user_id', { ascending: true });
    });

    if (error) {
      logger.error('Error listing users', error);
      throw error;
    }
    return (data || []).map(normalizeUserDepartmentRow);
  },

  async createUser(userData) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('users')
      .insert([userData])
      .select()
      .single();

    if (isMissingDemoColumnError(error) || isMissingApprovalColumnError(error)) {
      const { approval_status, approved_by, approved_at, rejection_reason, is_demo, ...compat } = userData;
      const retryPayload = isMissingApprovalColumnError(error)
        ? (isMissingDemoColumnError(error) ? compat : (is_demo !== undefined ? { ...compat, is_demo } : compat))
        : stripDemoColumns(userData);
      const retry = await client().from('users').insert([retryPayload]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      logger.error('Error creating user', error);
      throw error;
    }
    return data;
  },

  async updateUser(userId, updates) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('users')
      .update(updates)
      .eq('user_id', userId)
      .select()
      .single();

    if (isMissingDemoColumnError(error) || isMissingApprovalColumnError(error)) {
      const { approval_status, approved_by, approved_at, rejection_reason, is_demo, ...compat } = updates;
      const retryUpdates = isMissingApprovalColumnError(error)
        ? (isMissingDemoColumnError(error) ? compat : (is_demo !== undefined ? { ...compat, is_demo } : compat))
        : stripDemoColumns(updates);
      if (Object.keys(retryUpdates).length === 0) {
        return await this.getUserById(userId);
      }
      const retry = await client().from('users').update(retryUpdates).eq('user_id', userId).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      logger.error('Error updating user', error);
      throw error;
    }
    return data;
  },

  async linkAuthId(userId, authId, additionalUpdates = {}) {
    if (!client()) return null;
    const updates = { auth_id: authId, ...additionalUpdates };
    const { data, error } = await client()
      .from('users')
      .update(updates)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      logger.error('Error linking user auth_id', error);
      throw error;
    }
    return data;
  },

  // =========================================================================
  // DEPARTMENTS & CATEGORIES
  // =========================================================================
  async getDepartments() {
    if (!client()) return [];
    // Column is dept_name (confirmed from schema); fallback tries dept_id order
    const { data, error } = await client()
      .from('departments')
      .select('*')
      .order('dept_id', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createDepartment(deptName) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('departments')
      .insert([{ dept_name: deptName }])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async updateDepartment(deptId, deptName) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('departments')
      .update({ dept_name: deptName })
      .eq('dept_id', deptId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getCategories() {
    if (!client()) return [];
    const { data, error } = await client()
      .from('categories')
      .select('*')
      .order('category_id', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  // =========================================================================
  // ACHIEVEMENTS
  // =========================================================================
  async getAchievements(filters = {}) {
    if (!client()) return [];
    const baseCols = `
      achievement_id, student_id, category_id, title, description, level,
      position, achievement_date, certificate_file_id, auto_filled,
      extraction_confidence, name_match, status, submitted_at,
      legacy_achievement_id, place, data_source, remarks, team_id,
      organization_name, stage_photo_file_id
    `;
    const withYearAndTeamCols = `${baseCols}, achievement_year, is_demo, teams(team_name)`;

    const normalizeAchievementRow = (row) => {
      if (!row || typeof row !== 'object') return row;
      const { teams: teamJoin, ...rest } = row;
      return {
        ...rest,
        team_name: teamJoin?.team_name || rest.team_name || null,
      };
    };

    const executeList = async (selectCols, applyYearFilter = true, applyDemoFilter = true) => {
      let query = client().from('achievements').select(selectCols);

      if (filters.student_id) {
        let teamIds = [];
        try {
          const { data: memberTeams, error: memberErr } = await client()
            .from('team_members')
            .select('team_id')
            .eq('student_id', filters.student_id);

          if (!memberErr && Array.isArray(memberTeams) && memberTeams.length > 0) {
            teamIds = memberTeams.map(m => m.team_id).filter(Boolean);
          }
        } catch (err) {
          logger.warn('Failed to resolve team memberships in getAchievements:', err.message);
        }

        if (teamIds.length > 0) {
          query = query.or(`student_id.eq.${filters.student_id},team_id.in.(${teamIds.join(',')})`);
        } else {
          query = query.eq('student_id', filters.student_id);
        }
      } else if (filters.dept_id) {
        const { data: deptUsers, error: deptErr } = await client()
          .from('users')
          .select('user_id')
          .eq('dept_id', Number(filters.dept_id));

        if (deptErr) {
          logger.error('Error resolving department users in getAchievements', deptErr);
          throw deptErr;
        }

        const deptUserIds = (deptUsers || []).map(u => u.user_id).filter(Boolean);
        if (deptUserIds.length === 0) {
          return { data: [], error: null };
        }

        // Scope department queries strictly to achievements owned by students of that department
        query = query.in('student_id', deptUserIds);
      }

      if (Array.isArray(filters.category_ids) && filters.category_ids.length > 0) {
        query = query.in('category_id', filters.category_ids);
      } else if (filters.category_id) {
        query = query.eq('category_id', filters.category_id);
      }
      if (filters.status) query = query.eq('status', filters.status);
      if (filters.level) query = query.eq('level', filters.level);
      if (filters.team_id) query = query.eq('team_id', filters.team_id);
      if (applyDemoFilter && typeof filters.is_demo === 'boolean') {
        query = query.eq('is_demo', filters.is_demo);
      }

      const rawYear = filters.achievement_year !== undefined ? filters.achievement_year : filters.year;
      if (
        applyYearFilter &&
        rawYear !== undefined &&
        rawYear !== null &&
        String(rawYear).trim() !== '' &&
        String(rawYear).trim().toLowerCase() !== 'all'
      ) {
        const yrText = String(rawYear).trim();
        if (/^(unknown|null)$/i.test(yrText)) {
          query = query.is('achievement_year', null);
        } else if (/^\d{4}$/.test(yrText)) {
          query = query.eq('achievement_year', Number(yrText));
        }
      }

      if (filters.limit) query = query.limit(Number(filters.limit));
      if (filters.offset !== undefined) query = query.range(Number(filters.offset), Number(filters.offset) + (Number(filters.limit) || 50) - 1);

      return await query.order('achievement_id', { ascending: false });
    };

    const buildSelectCols = ({ includeYear, includeDemo, includeTeams }) => {
      const parts = [baseCols];
      if (includeYear) parts.push('achievement_year');
      if (includeDemo) parts.push('is_demo');
      if (includeTeams) parts.push('teams(team_name)');
      return parts.join(', ');
    };

    const opts = { includeYear: true, includeDemo: true, includeTeams: true };
    let data = null;
    let error = null;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      ({ data, error } = await executeList(
        buildSelectCols(opts),
        opts.includeYear,
        opts.includeDemo
      ));
      if (!error) break;

      const msg = error.message || '';
      const isSchemaMismatch =
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        error.code === 'PGRST200' ||
        /achievement_year|teams|is_demo/i.test(msg);
      if (!isSchemaMismatch) break;

      let changed = false;
      if (opts.includeDemo && /is_demo/i.test(msg)) {
        opts.includeDemo = false;
        changed = true;
      }
      if (opts.includeTeams && (/teams/i.test(msg) || error.code === 'PGRST200')) {
        opts.includeTeams = false;
        changed = true;
      }
      if (opts.includeYear && /achievement_year/i.test(msg)) {
        opts.includeYear = false;
        changed = true;
      }
      if (!changed) {
        // Fallback: drop remaining optional columns gracefully if driver message was generic
        if (opts.includeDemo) {
          opts.includeDemo = false;
          changed = true;
        } else if (opts.includeTeams) {
          opts.includeTeams = false;
          changed = true;
        } else if (opts.includeYear) {
          opts.includeYear = false;
          changed = true;
        }
      }
      if (!changed) break;
    }

    if (error) {
      logger.error('Error fetching achievements', error);
      throw error;
    }
    return (data || []).map(normalizeAchievementRow);
  },

  async findPotentialDuplicateAchievements(title, achievementDate) {
    if (!client()) return [];
    const normalizedTitle = (title || '').trim().toLowerCase();
    if (!normalizedTitle) return [];

    let query = client()
      .from('achievements')
      .select('achievement_id, student_id, title, achievement_date, team_id, status')
      .neq('status', 'Rejected');

    if (achievementDate === null || achievementDate === undefined || achievementDate === '') {
      query = query.is('achievement_date', null);
    } else {
      query = query.eq('achievement_date', achievementDate);
    }

    const { data, error } = await query;

    if (error) {
      logger.warn('Error querying potential duplicates', error);
      return [];
    }

    // Exact normalized comparison in JS avoids PostgreSQL ILIKE wildcard injection ('%', '_')
    return (data || []).filter(
      (row) => row.title && row.title.trim().toLowerCase() === normalizedTitle
    );
  },

  async getAchievementById(achievementId) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('achievements')
      .select('*, teams(team_name)')
      .eq('achievement_id', achievementId)
      .maybeSingle();

    if (error && (error.code === 'PGRST200' || /teams/i.test(error.message || ''))) {
      const retry = await client()
        .from('achievements')
        .select('*')
        .eq('achievement_id', achievementId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      logger.error(`Error fetching achievement ${achievementId}`, error);
      throw error;
    }
    if (!data) return null;
    const { teams: teamJoin, ...rest } = data;
    return {
      ...rest,
      team_name: teamJoin?.team_name || rest.team_name || null,
    };
  },

  async createAchievement(payload) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('achievements')
      .insert([payload])
      .select()
      .single();

    // Fallback if live database lacks optional newer columns (resubmission_*, achievement_year, or is_demo)
    if (
      error &&
      (error.code === '42703' || error.code === 'PGRST204' || /resubmission_|achievement_year|is_demo/i.test(error.message || '')) &&
      ('resubmission_of_id' in payload || 'resubmission_cycle' in payload || 'achievement_year' in payload || 'is_demo' in payload)
    ) {
      const { resubmission_of_id, resubmission_cycle, achievement_year, is_demo, ...compatiblePayload } = payload;
      const retry = await client()
        .from('achievements')
        .insert([compatiblePayload])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      logger.error('Error inserting achievement', error);
      throw error;
    }
    return data;
  },

  async updateAchievement(achievementId, updates) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('achievements')
      .update(updates)
      .eq('achievement_id', achievementId)
      .select()
      .single();

    if (
      error &&
      (error.code === '42703' || error.code === 'PGRST204' || /achievement_year/i.test(error.message || '')) &&
      'achievement_year' in updates
    ) {
      const { achievement_year, ...compatibleUpdates } = updates;
      if (Object.keys(compatibleUpdates).length === 0) {
        return await this.getAchievementById(achievementId);
      }
      const retry = await client()
        .from('achievements')
        .update(compatibleUpdates)
        .eq('achievement_id', achievementId)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      logger.error(`Error updating achievement ${achievementId}`, error);
      throw error;
    }
    return data;
  },

  // =========================================================================
  // VERIFICATION
  // =========================================================================
  async getVerificationsByAchievementId(achievementId) {
    if (!client()) return [];
    const { data, error } = await client()
      .from('verification')
      .select('*')
      .eq('achievement_id', achievementId)
      .order('verified_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async recordVerification({ achievementId, verifiedBy, decision, remarks }) {
    if (!client()) return null;

    // 1. Insert verification record
    const { data: verData, error: verError } = await client()
      .from('verification')
      .insert([{
        achievement_id: achievementId,
        verified_by: verifiedBy,
        decision,
        remarks: remarks || (decision === 'Verified' ? 'Approved by coordinator.' : ''),
        verified_at: new Date().toISOString(),
      }])
      .select()
      .single();

    if (verError) {
      logger.error('Error inserting verification record', verError);
      throw verError;
    }

    // 2. Update achievement status & remarks (Pending-only check)
    const finalRemarks = remarks || (decision === 'Verified' ? 'Approved by coordinator.' : '');
    const { data: achData, error: achError } = await client()
      .from('achievements')
      .update({ status: decision, remarks: finalRemarks })
      .eq('achievement_id', achievementId)
      .eq('status', 'Pending')
      .select()
      .single();

    if (achError) {
      logger.error('Error updating achievement status after verification', achError);
      throw achError;
    }

    return {
      verification: verData,
      achievement: achData,
    };
  },

  // =========================================================================
  // TEAMS & TEAM MEMBERS
  // =========================================================================
  async createTeam(teamName, createdBy, isDemo = false) {
    if (!client()) return null;
    const insertTeam = {
      team_name: teamName,
      created_by: createdBy,
      created_at: new Date().toISOString(),
      is_demo: Boolean(isDemo),
    };
    let { data, error } = await client()
      .from('teams')
      .insert([insertTeam])
      .select()
      .single();

    if (error && isMissingDemoColumnError(error)) {
      ({ data, error } = await client()
        .from('teams')
        .insert([stripDemoColumns(insertTeam)])
        .select()
        .single());
    }

    if (error) throw error;
    return data;
  },

  async addTeamMember(teamId, studentId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('team_members')
      .insert([{
        team_id: teamId,
        student_id: studentId,
        joined_at: new Date().toISOString(),
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getTeamMembers(teamId) {
    if (!client()) return [];
    const { data, error } = await client()
      .from('team_members')
      .select(`
        team_id, student_id, joined_at,
        users:student_id ( user_id, name, usn_or_emp_id, email, dept_id, photo_file_id )
      `)
      .eq('team_id', teamId);

    if (error) throw error;
    return data || [];
  },

  async getUserTeams(studentId) {
    if (!client()) return [];
    const { data, error } = await client()
      .from('team_members')
      .select('team_id, teams:team_id ( team_id, team_name, created_by, created_at )')
      .eq('student_id', studentId);

    if (error) throw error;
    return data ? data.map(d => d.teams) : [];
  },

  // =========================================================================
  // POSTERS & TEMPLATES
  // =========================================================================
  _normalizeTemplateRow(row) {
    if (!row) return null;
    const lc = row.layout_config || {};
    const theme = row.theme || lc._theme || {
      primaryColor: lc.primaryColor || '#8B1A3A',
      accentColor: lc.accentColor || '#D4AF37',
      bgColor: lc.bgColor || '#FAF5F5',
      textColor: lc.textColor || '#1A181B',
      fontHeading: lc.fontHeading || 'Outfit',
    };
    return {
      ...row,
      category: row.category || lc._category || lc.category || 'General',
      theme,
      layout_config: lc,
    };
  },

  async getPosterTemplates() {
    if (!client()) return [];
    const { data, error } = await client()
      .from('poster_templates')
      .select('*')
      .order('template_id', { ascending: true });

    if (error) throw error;
    return (data || []).map((row) => this._normalizeTemplateRow(row));
  },

  async getPosterTemplateById(templateId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('poster_templates')
      .select('*')
      .eq('template_id', templateId)
      .maybeSingle();

    if (error) throw error;
    return this._normalizeTemplateRow(data);
  },

  async createPosterTemplate(templateData) {
    if (!client()) return null;
    const mergedLayoutConfig = {
      ...(templateData.layout_config || {}),
      ...(templateData.theme || {}),
      _theme: templateData.theme || null,
      _category: templateData.category || 'General',
    };
    const templateInsert = {
      template_name: templateData.template_name,
      layout_config: mergedLayoutConfig,
      is_active: templateData.is_active !== undefined ? Boolean(templateData.is_active) : true,
      ...(templateData.created_by !== undefined ? { created_by: templateData.created_by } : {}),
      ...(templateData.is_demo !== undefined ? { is_demo: Boolean(templateData.is_demo) } : {}),
    };
    let { data, error } = await client()
      .from('poster_templates')
      .insert([templateInsert])
      .select()
      .single();

    if (isMissingDemoColumnError(error) && 'is_demo' in templateInsert) {
      const retry = await client()
        .from('poster_templates')
        .insert([stripDemoColumns(templateInsert)])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;
    return this._normalizeTemplateRow(data);
  },

  async updatePosterTemplate(templateId, updates) {
    if (!client()) return null;
    const existing = await this.getPosterTemplateById(templateId);
    if (!existing) return null;

    const payload = {};
    if (updates.template_name !== undefined) payload.template_name = updates.template_name;
    if (updates.is_active !== undefined) payload.is_active = Boolean(updates.is_active);
    if (updates.layout_config !== undefined || updates.theme !== undefined || updates.category !== undefined) {
      const nextTheme = updates.theme !== undefined ? updates.theme : existing.theme;
      const nextCategory = updates.category !== undefined ? updates.category : existing.category;
      const nextLayout = updates.layout_config !== undefined ? updates.layout_config : existing.layout_config;
      payload.layout_config = {
        ...(nextLayout || {}),
        ...(nextTheme || {}),
        _theme: nextTheme || null,
        _category: nextCategory || 'General',
      };
    }

    const { data, error } = await client()
      .from('poster_templates')
      .update(payload)
      .eq('template_id', templateId)
      .select()
      .single();

    if (error) throw error;
    return this._normalizeTemplateRow(data);
  },

  async deletePosterTemplate(templateId) {
    if (!client()) return null;
    const { error } = await client()
      .from('poster_templates')
      .delete()
      .eq('template_id', templateId);

    if (error) throw error;
    return true;
  },

  async getPosters(filters = {}) {
    if (!client()) return [];
    let query = client()
      .from('posters')
      .select('*');

    if (filters.achievement_id) query = query.eq('achievement_id', filters.achievement_id);
    if (filters.template_id) query = query.eq('template_id', filters.template_id);
    if (filters.generated_by) query = query.eq('generated_by', filters.generated_by);

    const { data, error } = await query.order('poster_id', { ascending: false });
    if (error) throw error;
    return (data || []).map((p) => ({
      ...p,
      is_published: p.is_published !== undefined ? p.is_published : Boolean(p.edit_data?._is_published),
    }));
  },

  async getPosterById(posterId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('posters')
      .select('*')
      .eq('poster_id', posterId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return {
      ...data,
      is_published: data.is_published !== undefined ? data.is_published : Boolean(data.edit_data?._is_published),
    };
  },

  async createPoster(posterData) {
    if (!client()) return null;
    const posterInsert = {
      achievement_id: posterData.achievement_id,
      template_id: posterData.template_id,
      generated_by: posterData.generated_by,
      edit_data: posterData.edit_data,
      poster_file_id: posterData.poster_file_id || null,
      generated_at: new Date().toISOString(),
      last_edited_at: new Date().toISOString(),
      ...(posterData.is_demo !== undefined ? { is_demo: Boolean(posterData.is_demo) } : {}),
    };
    let { data, error } = await client()
      .from('posters')
      .insert([posterInsert])
      .select()
      .single();

    if (isMissingDemoColumnError(error) && 'is_demo' in posterInsert) {
      const retry = await client()
        .from('posters')
        .insert([stripDemoColumns(posterInsert)])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;
    return {
      ...data,
      is_published: data.is_published !== undefined ? data.is_published : Boolean(data.edit_data?._is_published),
    };
  },

  async updatePoster(posterId, updates) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('posters')
      .update({
        ...updates,
        last_edited_at: new Date().toISOString(),
      })
      .eq('poster_id', posterId)
      .select()
      .single();

    // Fallback if live database does not yet have posters.is_published column
    if (
      error &&
      'is_published' in updates &&
      (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('is_published'))
    ) {
      const existing = await this.getPosterById(posterId);
      const mergedEditData = {
        ...(existing?.edit_data || {}),
        ...(updates.edit_data || {}),
        _is_published: Boolean(updates.is_published),
      };
      const { is_published, ...restUpdates } = updates;
      const retry = await client()
        .from('posters')
        .update({
          ...restUpdates,
          edit_data: mergedEditData,
          last_edited_at: new Date().toISOString(),
        })
        .eq('poster_id', posterId)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;
    return {
      ...data,
      is_published: data.is_published !== undefined ? data.is_published : Boolean(data.edit_data?._is_published),
    };
  },

  async deletePoster(posterId) {
    if (!client()) return null;
    const { error } = await client()
      .from('posters')
      .delete()
      .eq('poster_id', posterId);

    if (error) throw error;
    return true;
  },

  // =========================================================================
  // REPORT LOG
  // =========================================================================
  async logReport({ generatedBy, reportType = 'ACHIEVEMENT_EXPORT', format, filtersApplied = {}, filtersUsed, is_demo }) {
    if (!client()) return null;
    const insertRow = {
      format: format || reportType || 'ACHIEVEMENT_EXPORT',
      generated_by: generatedBy,
      filters_used: filtersUsed || filtersApplied || {},
      generated_at: new Date().toISOString(),
      ...(typeof is_demo === 'boolean' ? { is_demo } : {}),
    };
    let { data, error } = await client()
      .from('report_log')
      .insert([insertRow])
      .select()
      .single();

    if (isMissingDemoColumnError(error) && 'is_demo' in insertRow) {
      const retry = await client()
        .from('report_log')
        .insert([stripDemoColumns(insertRow)])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;
    return data;
  },

  async getReportLogs() {
    if (!client()) return [];
    const { data, error } = await client()
      .from('report_log')
      .select('*')
      .order('generated_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  // =========================================================================
  // COORDINATOR CATEGORY ASSIGNMENTS
  // =========================================================================

  /**
   * Helper that executes a query against 'coordinator_category_assignments' (primary)
   * and falls back to 'coordinator_categories' if the first table does not exist.
   */
  async _queryCoordinatorTable(queryBuilderFn) {
    if (!client()) return { data: null, error: null };
    
    // Try coordinator_category_assignments first (verified live table name)
    let res = await queryBuilderFn(client().from('coordinator_category_assignments'));
    if (res.error && (res.error.code === '42P01' || res.error.message?.includes('does not exist') || res.error.message?.includes('not found'))) {
      // Fallback to coordinator_categories
      res = await queryBuilderFn(client().from('coordinator_categories'));
    }
    return res;
  },

  /**
   * Returns all category assignments for a single coordinator (supports multi-category Coordinators).
   */
  async getCoordinatorCategoriesForUser(coordinatorId) {
    if (!client()) return [];
    const { data, error } = await this._queryCoordinatorTable(q =>
      q.select('assignment_id, coordinator_id, category_id, assigned_by, assigned_at')
       .eq('coordinator_id', coordinatorId)
       .order('category_id', { ascending: true })
    );

    if (error) {
      logger.error('Error fetching coordinator categories for user', error);
      throw error;
    }
    return data || [];
  },

  /**
   * Returns the primary category assignment for a single coordinator, or null.
   */
  async getCoordinatorCategory(coordinatorId) {
    if (!client()) return null;
    const { data, error } = await this._queryCoordinatorTable(q =>
      q.select('assignment_id, coordinator_id, category_id, assigned_by, assigned_at')
       .eq('coordinator_id', coordinatorId)
       .order('category_id', { ascending: true })
       .limit(1)
       .maybeSingle()
    );

    if (error) {
      logger.error('Error fetching coordinator category', error);
      throw error;
    }
    return data;
  },

  /**
   * Returns all coordinator→category assignments with coordinator user details.
   */
  async getCoordinatorCategories() {
    if (!client()) return [];
    const { data, error } = await this._queryCoordinatorTable(q =>
      q.select(`
        assignment_id, coordinator_id, category_id, assigned_by, assigned_at,
        users:coordinator_id ( user_id, name, email, usn_or_emp_id, is_active, role )
      `)
      .order('category_id', { ascending: true })
    );

    if (error) {
      // If join syntax fails, fallback to simple query
      const fallback = await this._queryCoordinatorTable(q =>
        q.select('assignment_id, coordinator_id, category_id, assigned_by, assigned_at')
         .order('category_id', { ascending: true })
      );
      if (fallback.error) {
        logger.error('Error fetching coordinator categories', fallback.error);
        throw fallback.error;
      }
      return fallback.data || [];
    }
    return data || [];
  },

  /**
   * Returns active users eligible to become category coordinators (Faculty, Coordinator, Admin).
   */
  async getEligibleCoordinators(isDemoFilter = undefined) {
    if (!client()) return [];
    let res = await client()
      .from('users')
      .select('user_id, name, email, usn_or_emp_id, role, dept_id, is_active, is_demo')
      .in('role', ['Coordinator', 'Faculty', 'Admin'])
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (isMissingDemoColumnError(res.error)) {
      res = await client()
        .from('users')
        .select('user_id, name, email, usn_or_emp_id, role, dept_id, is_active')
        .in('role', ['Coordinator', 'Faculty', 'Admin'])
        .eq('is_active', true)
        .order('name', { ascending: true });
    }

    if (res.error) {
      logger.error('Error fetching eligible coordinators', res.error);
      throw res.error;
    }
    const list = res.data || [];
    if (typeof isDemoFilter === 'boolean') {
      return list.filter((u) =>
        typeof u.is_demo === 'boolean'
          ? u.is_demo === isDemoFilter
          : (/^(?:4MW99DM\d{3}|DEMO-[A-Z]+-\d+)$/i.test(String(u.usn_or_emp_id || '').trim()) === isDemoFilter)
      );
    }
    return list;
  },

  /**
   * Assign a coordinator to a category.
   * Performs an immediate replacement: removes any existing assignment for that category,
   * then inserts the new assignment, ensuring strict 1-to-1 mapping and immediate access update.
   */
  async assignCoordinatorCategory(coordinatorId, categoryId, assignedBy) {
    if (!client()) return null;

    // 1. Remove any previous assignment on this category (immediate revocation for previous coordinator)
    await this.removeCoordinatorCategory(categoryId);

    // 2. Insert new assignment
    const { data, error } = await this._queryCoordinatorTable(q =>
      q.insert([{
        coordinator_id: coordinatorId,
        category_id:    categoryId,
        assigned_by:    assignedBy,
        assigned_at:    new Date().toISOString(),
      }])
      .select()
      .single()
    );

    if (error) {
      logger.error('Error assigning coordinator category', error);
      throw error;
    }
    return data;
  },

  /**
   * Remove the coordinator assignment for a given category.
   */
  async removeCoordinatorCategory(categoryId) {
    if (!client()) return null;
    const { error } = await this._queryCoordinatorTable(q =>
      q.delete().eq('category_id', categoryId)
    );

    if (error) {
      logger.error('Error removing coordinator category', error);
      throw error;
    }
    return true;
  },

  // =========================================================================
  // POSTERS — additional helpers
  // =========================================================================

  /**
   * Get all achievement IDs linked to a poster (poster_achievements table).
   */
  async getPosterAchievements(posterId) {
    if (!client()) return [];
    const { data, error } = await client()
      .from('poster_achievements')
      .select('*')
      .eq('poster_id', posterId);

    if (error) throw error;
    return data || [];
  },

  /**
   * Link an achievement to a poster (many-to-many via poster_achievements).
   */
  async linkPosterAchievement(posterId, achievementId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('poster_achievements')
      .upsert([{ poster_id: posterId, achievement_id: achievementId }], {
        onConflict: 'poster_id,achievement_id',
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Remove all linked achievements for a poster before re-syncing.
   */
  async unlinkPosterAchievements(posterId) {
    if (!client()) return null;
    const { error } = await client()
      .from('poster_achievements')
      .delete()
      .eq('poster_id', posterId);

    if (error) throw error;
    return true;
  },

  // ---------------------------------------------------------------------------
  // STUDENT PARTICIPATIONS (No-Verification Self-Recorded Events)
  // ---------------------------------------------------------------------------

  async getParticipationsByStudent(studentId, filters = {}) {
    if (!client()) return [];
    let query = client()
      .from('participations')
      .select('*, categories(category_name)')
      .eq('student_id', Number(studentId))
      .order('event_date', { ascending: false })
      .order('participation_id', { ascending: false });

    if (filters.category_id) {
      query = query.eq('category_id', Number(filters.category_id));
    }
    if (filters.level) {
      query = query.eq('level', filters.level);
    }

    const { data, error } = await query;
    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (/participations/i.test(error.message || '') && /does not exist|could not find the table/i.test(error.message || ''))
      ) {
        logger.warn('participations table not found yet (Migration 008 pending); returning empty list.');
        return [];
      }
      throw error;
    }
    return data || [];
  },

  async getParticipationById(participationId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('participations')
      .select('*, categories(category_name)')
      .eq('participation_id', Number(participationId))
      .maybeSingle();

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (/participations/i.test(error.message || '') && /does not exist|could not find the table/i.test(error.message || ''))
      ) {
        throw Object.assign(
          new Error('Participations table is not initialized yet. Please run Migration 008.'),
          { statusCode: 503 }
        );
      }
      throw error;
    }
    return data || null;
  },

  async createParticipation(record) {
    if (!client()) return null;
    let { data, error } = await client()
      .from('participations')
      .insert([record])
      .select('*, categories(category_name)')
      .single();

    if (isMissingDemoColumnError(error) && record && 'is_demo' in record) {
      const retry = await client()
        .from('participations')
        .insert([stripDemoColumns(record)])
        .select('*, categories(category_name)')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (/participations/i.test(error.message || '') && /does not exist|could not find the table/i.test(error.message || ''))
      ) {
        throw Object.assign(
          new Error('Participations table is not initialized yet. Please run Migration 008.'),
          { statusCode: 503 }
        );
      }
      throw error;
    }
    return data;
  },

  async updateParticipation(participationId, updates) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('participations')
      .update(updates)
      .eq('participation_id', Number(participationId))
      .select('*, categories(category_name)')
      .single();

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (/participations/i.test(error.message || '') && /does not exist|could not find the table/i.test(error.message || ''))
      ) {
        throw Object.assign(
          new Error('Participations table is not initialized yet. Please run Migration 008.'),
          { statusCode: 503 }
        );
      }
      throw error;
    }
    return data;
  },

  async deleteParticipation(participationId) {
    if (!client()) return null;
    const { data, error } = await client()
      .from('participations')
      .delete()
      .eq('participation_id', Number(participationId))
      .select()
      .maybeSingle();

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (/participations/i.test(error.message || '') && /does not exist|could not find the table/i.test(error.message || ''))
      ) {
        throw Object.assign(
          new Error('Participations table is not initialized yet. Please run Migration 008.'),
          { statusCode: 503 }
        );
      }
      throw error;
    }
    return data || true;
  },
};

module.exports = db;
