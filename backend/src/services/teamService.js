const db = require('../integrations/supabase/db');
const { ROLES } = require('../constants/roles');

const teamService = {
  async createTeam(payload, creatorUser) {
    if (creatorUser.role !== ROLES.STUDENT && creatorUser.role !== ROLES.ADMIN) {
      throw new Error('Only students can create collaborative teams.');
    }

    const teamName = (payload.team_name || payload.teamName || '').trim();
    if (!teamName) {
      throw new Error('Team name is required.');
    }

    const rawMemberIds = payload.member_ids || payload.memberIds || [];

    // 1. Create Team record
    const team = await db.createTeam(teamName, creatorUser.user_id);

    // 2. Add Creator as non-removable Team Lead
    await db.addTeamMember(team.team_id, creatorUser.user_id);

    // 3. Validate and Add Collaborators
    const uniqueMemberIds = [...new Set(rawMemberIds.map(Number))].filter(id => id && id !== creatorUser.user_id);

    for (const memberId of uniqueMemberIds) {
      const candidate = await db.getUserById(memberId);
      if (!candidate) {
        throw new Error(`Member with user ID ${memberId} not found.`);
      }
      if (!candidate.is_active) {
        throw new Error(`Cannot add member ${candidate.name}: Account is inactive.`);
      }
      if (candidate.role !== ROLES.STUDENT) {
        throw new Error(`Cannot add user ${candidate.name}: Collaborators must be active students.`);
      }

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
      throw new Error(`Team with ID ${teamId} not found.`);
    }

    // Check if user is authorized to view
    if (user.role === ROLES.STUDENT) {
      const isMember = members.some(m => m.student_id === user.user_id);
      if (!isMember) {
        throw new Error('Access denied: You are not a member of this team.');
      }
    }

    return {
      team_id: teamId,
      members,
    };
  },

  async getUserTeams(userId) {
    return await db.getUserTeams(userId);
  },
};

module.exports = teamService;
