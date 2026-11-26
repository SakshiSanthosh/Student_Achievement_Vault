'use strict';

const achievementService = require('../src/services/achievementService');
const teamService = require('../src/services/teamService');
const db = require('../src/integrations/supabase/db');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/services/teamService');

describe('Team Achievement Submissions & Collaborative Workflows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockStudent = {
    user_id: 10,
    role: ROLES.STUDENT,
    name: 'Suhas Rao',
  };

  test('creates a team and links members when type is "Team" without pre-existing team_id', async () => {
    teamService.createTeam.mockResolvedValue({
      team: {
        team_id: 99,
        team_name: 'Hackathon Innovators',
        created_by: 10,
      },
      members: [
        { team_id: 99, student_id: 10, role_in_team: 'Creator' },
        { team_id: 99, student_id: 11, role_in_team: 'Member' },
      ],
    });

    db.createAchievement.mockImplementation(async (record) => ({
      achievement_id: 501,
      ...record,
    }));

    const payload = {
      title: 'Smart India Hackathon 2026',
      category: 'Technical',
      level: 'National',
      position: 'First Place',
      achievement_date: '2026-10-15',
      type: 'Team',
      team_name: 'Hackathon Innovators',
      members: [10, 11],
      description: 'Built an AI health monitor',
    };

    const result = await achievementService.createAchievement(payload, mockStudent);

    expect(teamService.createTeam).toHaveBeenCalledWith(
      {
        team_name: 'Hackathon Innovators',
        member_ids: [10, 11],
      },
      mockStudent
    );

    expect(db.createAchievement).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Smart India Hackathon 2026',
        team_id: 99,
        category_id: 1, // Technical
        level: 'National',
        data_source: 'TEAM_PORTAL',
        status: STATUS.PENDING,
      })
    );

    expect(result.achievement_id).toBe(501);
    expect(result.team_id).toBe(99);
  });

  test('submits individual achievement without team creation when type is Individual', async () => {
    db.createAchievement.mockImplementation(async (record) => ({
      achievement_id: 502,
      ...record,
    }));

    const payload = {
      title: 'Solo Coding Championship',
      category: 'Technical',
      level: 'State',
      position: 'First Place',
      achievement_date: '2026-09-20',
      type: 'Individual',
    };

    const result = await achievementService.createAchievement(payload, mockStudent);

    expect(teamService.createTeam).not.toHaveBeenCalled();
    expect(db.createAchievement).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Solo Coding Championship',
        team_id: null,
        category_id: 1,
        data_source: 'STUDENT_PORTAL',
      })
    );
    expect(result.team_id).toBeNull();
  });

  test('blocks non-student users from creating achievements', async () => {
    const facultyUser = {
      user_id: 2,
      role: ROLES.FACULTY,
    };

    await expect(
      achievementService.createAchievement(
        {
          title: 'Paper Publication',
          category: 'Academic',
          level: 'College',
          position: 'Published',
          achievement_date: '2026-08-01',
        },
        facultyUser
      )
    ).rejects.toMatchObject({
      message: 'Only active students can submit achievement records.',
      statusCode: 403,
    });
  });
});
