const db = require('../integrations/supabase/db');
const { ROLES, normalizeRole } = require('../constants/roles');
const { resolveCategoryId, resolveCoordinatorCategoryIds } = require('../constants/categories');
const {
  isDemoAccount,
  assertSameDemoScope,
  stripDemoDisplayMarkers,
  sanitizeDemoUserDisplay,
} = require('../utils/demoScope');

const teamService = {
  async createTeam(payload, creatorUser) {
    const creatorRole = normalizeRole(creatorUser?.role);
    if (creatorRole !== ROLES.STUDENT && creatorRole !== ROLES.ADMIN) {
      throw Object.assign(
        new Error('Only students can create collaborative teams.'),
        { statusCode: 403 }
      );
    }

    const teamName = (payload.team_name || payload.teamName || '').trim();
    if (!teamName) {
      throw Object.assign(new Error('Team name is required.'), { statusCode: 400 });
    }

    const rawMemberIds = payload.member_ids || payload.memberIds || [];

    // Validate all members before creating team rows to avoid partial writes
    const uniqueMemberIds = [...new Set(rawMemberIds.map(Number))].filter(id => id && id !== creatorUser.user_id);

    for (const memberId of uniqueMemberIds) {
      const candidate = await db.getUserById(memberId);
      if (!candidate) {
        throw Object.assign(new Error(`Member with user ID ${memberId} not found.`), { statusCode: 404 });
      }
      if (!candidate.is_active) {
        throw Object.assign(new Error(`Cannot add member ${candidate.name}: Account is inactive.`), { statusCode: 400 });
      }
      assertSameDemoScope(
        candidate,
        creatorUser,
        'Access denied: Cannot add a collaborator across demo and real environments.'
      );
      if (normalizeRole(candidate.role) !== ROLES.STUDENT) {
        throw Object.assign(
          new Error(`Cannot add user ${candidate.name}: Collaborators must be active students.`),
          { statusCode: 400 }
        );
      }
    }

    // 1. Create Team record
    const team = await db.createTeam(teamName, creatorUser.user_id, isDemoAccount(creatorUser));

    // 2. Add Creator as Team Lead
    await db.addTeamMember(team.team_id, creatorUser.user_id);

    // 3. Add validated Collaborators
    for (const memberId of uniqueMemberIds) {
      await db.addTeamMember(team.team_id, memberId);
    }

    const members = await db.getTeamMembers(team.team_id);
    return {
      team,
      members,
    };
  },

  async getTeamDetails(teamId, user) {
    const members = await db.getTeamMembers(teamId);
    if (!members || members.length === 0) {
      throw Object.assign(new Error(`Team with ID ${teamId} not found.`), { statusCode: 404 });
    }

    const userRole = normalizeRole(user?.role);
    const hasDemoMember = members.some((m) => isDemoAccount(m.users || m));
    assertSameDemoScope({ is_demo: hasDemoMember }, user, 'Access denied: Cross-environment team access is prohibited.');

    if (userRole === ROLES.STUDENT) {
      const isMember = members.some(m => m.student_id === user.user_id);
      if (!isMember) {
        throw Object.assign(
          new Error('Access denied: You are not a member of this team.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole === ROLES.FACULTY) {
      throw Object.assign(
        new Error('Access denied: Faculty accounts do not have application access.'),
        { statusCode: 403 }
      );
    } else if (userRole === ROLES.HOD) {
      if (!user.dept_id) {
        throw Object.assign(
          new Error(`Access denied: ${user.role} account has no assigned department.`),
          { statusCode: 403 }
        );
      }
      const hasDeptMember = members.some((m) => {
        const deptId = m.dept_id ?? m.users?.dept_id;
        return deptId != null && Number(deptId) === Number(user.dept_id);
      });
      if (!hasDeptMember) {
        throw Object.assign(
          new Error('Access denied: Team belongs outside your assigned department.'),
          { statusCode: 403 }
        );
      }
    } else if (userRole === ROLES.COORDINATOR) {
      const assignedCatIds = await resolveCoordinatorCategoryIds(db, user.user_id);
      if (assignedCatIds.length === 0) {
        throw Object.assign(
          new Error('Access denied: Coordinator has no assigned category.'),
          { statusCode: 403 }
        );
      }
      const teamAchs = typeof db.getAchievements === 'function'
        ? await db.getAchievements({ team_id: teamId })
        : [];
      const inAssignedCategory = Array.isArray(teamAchs) && teamAchs.some(
        (a) => assignedCatIds.includes(resolveCategoryId(a.category_id ?? a.category))
      );
      if (!inAssignedCategory) {
        throw Object.assign(
          new Error('Access denied: Team has no achievement in your assigned categories.'),
          { statusCode: 403 }
        );
      }
    }

    const displayMembers = hasDemoMember
      ? members.map((m) => ({
          ...m,
          ...(m.users ? { users: sanitizeDemoUserDisplay({ ...m.users, is_demo: true }) } : {}),
        }))
      : members;

    return {
      team_id: teamId,
      members: displayMembers,
    };
  },

  async getUserTeams(userId) {
    const teams = await db.getUserTeams(userId);
    if (!Array.isArray(teams)) return teams;
    return teams.map((t) =>
      isDemoAccount(t) || isDemoAccount(t?.teams)
        ? {
            ...t,
            ...(t.team_name ? { team_name: stripDemoDisplayMarkers(t.team_name) } : {}),
            ...(t.teams ? { teams: { ...t.teams, team_name: stripDemoDisplayMarkers(t.teams.team_name) } } : {}),
          }
        : t
    );
  },
};

module.exports = teamService;
