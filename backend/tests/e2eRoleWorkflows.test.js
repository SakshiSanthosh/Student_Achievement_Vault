'use strict';

const posterController = require('../src/controllers/posterController');
const verificationController = require('../src/controllers/verificationController');
const achievementController = require('../src/controllers/achievementController');
const authController = require('../src/controllers/authController');
const coordinatorController = require('../src/controllers/coordinatorController');
const userController = require('../src/controllers/userController');
const reportController = require('../src/controllers/reportController');
const db = require('../src/integrations/supabase/db');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/client', () => {
  const mockRpc = jest.fn();
  return {
    supabase: {},
    supabaseAdmin: {
      auth: {
        signInWithPassword: jest.fn(),
        signUp: jest.fn(),
        resetPasswordForEmail: jest.fn(),
        admin: {
          updateUserById: jest.fn(),
        },
      },
      rpc: mockRpc,
    },
    getClientWithAuth: jest.fn(),
  };
});

// Helper to create mock Express req, res, next
function createMockReqRes({ body = {}, params = {}, query = {}, user = null, authToken = null } = {}) {
  const req = {
    body,
    params,
    query,
    user,
    authToken,
    headers: {},
  };
  const res = {
    statusCode: 200,
    bodyData: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.bodyData = data;
      return this;
    },
  };
  const next = jest.fn((err) => {
    if (err) {
      res.statusCode = err.statusCode || 500;
      res.bodyData = { success: false, error: err.message, message: err.message };
    }
  });
  return { req, res, next };
}

describe('Phase 4: End-to-End Role-Based Functional Workflows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. POSTER VISIBILITY & PUBLIC ACCESS LOCKDOWN
  // =========================================================================
  describe('Public & Student Poster Isolation Workflows', () => {
    test('unauthenticated / public caller is blocked from viewing posters with 401', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 101,
        achievement_id: 42,
        is_published: true,
        edit_data: { studentName: 'Ananya Rao', title: 'National Hackathon' },
      });

      const { req, res, next } = createMockReqRes({ params: { id: '101' } });
      await posterController.getPublicPosterById(req, res, next);

      expect(res.statusCode).toBe(401);
    });

    test('owning student can view published poster of their own Verified achievement', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 101,
        achievement_id: 42,
        is_published: true,
        edit_data: { studentName: 'Ananya Rao', title: 'National Hackathon' },
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 42,
        student_id: 18,
        status: STATUS.VERIFIED,
      });

      const { req, res, next } = createMockReqRes({
        params: { id: '101' },
        user: { user_id: 18, role: ROLES.STUDENT, is_active: true },
      });
      await posterController.getPublicPosterById(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(res.bodyData.success).toBe(true);
      expect(res.bodyData.data.poster_id).toBe(101);
    });

    test('other student is blocked from viewing another student published poster with 403', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 101,
        achievement_id: 42,
        is_published: true,
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 42,
        student_id: 18,
        status: STATUS.VERIFIED,
      });

      const { req, res, next } = createMockReqRes({
        params: { id: '101' },
        user: { user_id: 99, role: ROLES.STUDENT, is_active: true },
      });
      await posterController.getPublicPosterById(req, res, next);

      expect(res.statusCode).toBe(403);
    });

    test('authenticated user is blocked from viewing unpublished posters with 403', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 102,
        achievement_id: 42,
        is_published: false,
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 42,
        student_id: 18,
        status: STATUS.VERIFIED,
      });

      const { req, res, next } = createMockReqRes({
        params: { id: '102' },
        user: { user_id: 18, role: ROLES.STUDENT, is_active: true },
      });
      await posterController.getPublicPosterById(req, res, next);

      expect(res.statusCode).toBe(403);
    });

    test('authenticated admin gets 404 for non-existent poster', async () => {
      db.getPosterById.mockResolvedValue(null);

      const { req, res, next } = createMockReqRes({
        params: { id: '999' },
        user: { user_id: 1, role: ROLES.ADMIN, is_active: true },
      });
      await posterController.getPublicPosterById(req, res, next);

      expect(res.statusCode).toBe(404);
    });
  });

  // =========================================================================
  // 2. STUDENT ROLE WORKFLOWS
  // =========================================================================
  describe('Student Role Workflows', () => {
    const studentUser = {
      user_id: 10,
      role: ROLES.STUDENT,
      name: 'Suhas Rao',
      usn_or_emp_id: '4MW24AD055',
      dept_id: 1,
      is_active: true,
    };

    test('register rejects invalid USN format', async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: 'Invalid Student',
          email: 'invalid@sode-edu.in',
          usn: 'INVALID_USN',
          password: 'Password@123',
          photo_url: 'https://example.com/photo.jpg',
        },
      });

      await authController.register(req, res, next);
      expect(res.statusCode).toBe(400);
      const errMsg = res.bodyData.error || res.bodyData.message;
      expect(errMsg).toContain('Valid SMVITM USN is required');
    });

    test('submits individual achievement successfully', async () => {
      db.createAchievement.mockImplementation(async (record) => ({
        achievement_id: 201,
        ...record,
      }));

      const { req, res, next } = createMockReqRes({
        user: studentUser,
        body: {
          title: 'Algorithmic Coding Challenge',
          category: 'Technical',
          level: 'College',
          position: 'First Place',
          achievement_date: '2026-11-01',
          type: 'Individual',
          certificate_url: 'https://example.com/cert.pdf',
        },
      });

      await achievementController.createAchievement(req, res, next);
      expect(res.statusCode).toBe(201);
      expect(res.bodyData.data.achievement_id).toBe(201);
      expect(res.bodyData.data.team_id).toBeNull();
      expect(res.bodyData.data.data_source).toBe('STUDENT_PORTAL');
    });

    test('submits collaborative team achievement and auto-creates team', async () => {
      db.createTeam.mockResolvedValue({
        team_id: 88,
        team_name: 'Robotics Squad',
        created_by: 10,
      });
      db.getUserById.mockImplementation(async (id) => ({
        user_id: id,
        name: `Student ${id}`,
        role: ROLES.STUDENT,
        is_active: true,
      }));
      db.getTeamMembers.mockResolvedValue([
        { team_id: 88, student_id: 10, role_in_team: 'Creator' },
        { team_id: 88, student_id: 11, role_in_team: 'Member' },
      ]);
      db.addTeamMember.mockResolvedValue({});
      db.createAchievement.mockImplementation(async (record) => ({
        achievement_id: 202,
        ...record,
      }));

      const { req, res, next } = createMockReqRes({
        user: studentUser,
        body: {
          title: 'RoboWars 2026',
          category: 'Technical',
          level: 'National',
          position: 'Winners',
          achievement_date: '2026-11-10',
          type: 'Team',
          team_name: 'Robotics Squad',
          members: [10, 11],
          certificate_url: 'https://example.com/cert.pdf',
        },
      });

      await achievementController.createAchievement(req, res, next);
      expect(res.statusCode).toBe(201);
      expect(res.bodyData.data.achievement_id).toBe(202);
      expect(res.bodyData.data.team_id).toBe(88);
      expect(res.bodyData.data.data_source).toBe('TEAM_PORTAL');
    });

    test('changePassword rejects missing new password', async () => {
      const { req, res, next } = createMockReqRes({
        user: studentUser,
        body: { old_password: 'OldPassword@123' },
      });

      await authController.changePassword(req, res, next);
      expect(res.statusCode).toBe(400);
      const errMsg = res.bodyData.error || res.bodyData.message;
      expect(errMsg).toContain('required');
    });

    test('student directory lookup is scoped to active Students for team members', async () => {
      db.getUsers.mockResolvedValue([
        { user_id: 11, name: 'Peer Student', role: 'Student', is_active: true },
      ]);

      const { req, res, next } = createMockReqRes({
        user: studentUser,
      });

      await userController.getUsers(req, res, next);
      expect(res.statusCode).toBe(200);
      expect(db.getUsers).toHaveBeenCalledWith(
        expect.objectContaining({ role: ROLES.STUDENT, is_active: true })
      );
    });
  });

  // =========================================================================
  // 3. FACULTY / COORDINATOR ROLE WORKFLOWS
  // =========================================================================
  describe('Coordinator Role Workflows', () => {
    const coordUser = {
      user_id: 5,
      role: ROLES.COORDINATOR,
      name: 'Dr. Renita Sharon Monis',
      is_active: true,
    };

    test('getPendingVerifications filters queue to assigned category', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        coordinator_id: 5,
        category_id: 1, // Technical
      });
      db.getAchievements.mockResolvedValue([
        { achievement_id: 301, category_id: 1, status: STATUS.PENDING, title: 'Hackathon' },
      ]);

      const { req, res, next } = createMockReqRes({ user: coordUser });
      await verificationController.getPendingVerifications(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 1, status: STATUS.PENDING })
      );
    });

    test('recordDecision rejects rejection without mandatory remarks', async () => {
      db.getCoordinatorCategory.mockResolvedValue({ coordinator_id: 5, category_id: 1 });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 302,
        category_id: 1,
        status: STATUS.PENDING,
      });

      const { req, res, next } = createMockReqRes({
        user: coordUser,
        params: { achievementId: '302' },
        body: { decision: 'Rejected', remarks: '   ' },
      });

      await verificationController.recordDecision(req, res, next);
      expect(res.statusCode).toBe(400);
      const errMsg = res.bodyData.error || res.bodyData.message;
      expect(errMsg).toContain('Coordinator remarks are MANDATORY');
    });

    test('savePoster blocks generating poster for unverified achievement', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        coordinator_id: 5,
        category_id: 1,
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 303,
        category_id: 1,
        status: STATUS.PENDING,
      });

      const { req, res, next } = createMockReqRes({
        user: coordUser,
        body: { achievement_id: 303, template_id: 1 },
      });

      await posterController.savePoster(req, res, next);
      expect(res.statusCode).toBe(409);
      const errMsg = res.bodyData.error || res.bodyData.message;
      expect(errMsg).toContain("Only 'Verified' achievements can be featured");
    });
  });

  // =========================================================================
  // 4. HOD ROLE WORKFLOWS
  // =========================================================================
  describe('HOD Role Workflows', () => {
    const hodUser = {
      user_id: 20,
      role: ROLES.HOD,
      name: 'Dr. HOD CSE',
      dept_id: 1,
      is_active: true,
    };

    test('dashboard metrics are scoped to HOD department', async () => {
      db.getAchievements.mockResolvedValue([
        { achievement_id: 1, status: STATUS.VERIFIED, category_id: 1, level: 'State', dept_id: 1 },
      ]);

      const { req, res, next } = createMockReqRes({ user: hodUser });
      await reportController.getDashboardStats(req, res, next);

      expect(res.statusCode).toBe(200);
      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ dept_id: 1 })
      );
      expect(res.bodyData.data.total).toBe(1);
    });

    test('HOD is blocked from provisioning users', async () => {
      const { req, res, next } = createMockReqRes({
        user: hodUser,
        body: { name: 'Illegal Provision' },
      });

      await userController.createUser(req, res, next);
      expect(res.statusCode).toBe(403);
      const errMsg = res.bodyData.error || res.bodyData.message;
      expect(errMsg).toContain('Unauthorized');
    });
  });

  // =========================================================================
  // 5. ADMIN ROLE WORKFLOWS
  // =========================================================================
  describe('Admin Role Workflows', () => {
    const adminUser = {
      user_id: 1,
      role: ROLES.ADMIN,
      name: 'System Admin',
      is_active: true,
    };

    test('replaces coordinator category assignment and auto-promotes faculty', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 5,
        name: 'Dr. Renita',
        role: ROLES.FACULTY,
        is_active: true,
      });
      db.updateUser.mockResolvedValue({});
      db.assignCoordinatorCategory.mockResolvedValue({
        assignment_id: 50,
        coordinator_id: 5,
        category_id: 1,
      });

      const { req, res, next } = createMockReqRes({
        user: adminUser,
        body: { category_id: 1, coordinator_id: 5 },
      });

      await coordinatorController.assignCategory(req, res, next);
      expect(res.statusCode).toBe(201);
      expect(res.bodyData.success).toBe(true);
      expect(res.bodyData.data.coordinator_id).toBe(5);
    });

    test('resets target user password via Supabase Auth admin API', async () => {
      const authService = require('../src/services/authService');
      jest.spyOn(authService, 'adminResetPassword').mockResolvedValue({
        success: true,
        message: 'Password reset successfully for target student.',
      });

      const { req, res, next } = createMockReqRes({
        user: adminUser,
        params: { id: '25' },
        body: { new_password: 'Password@123' },
      });

      await userController.adminResetPassword(req, res, next);
      expect(res.statusCode).toBe(200);
      expect(res.bodyData.success).toBe(true);
    });

    test('toggles target user active status', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 30,
        is_active: true,
      });
      db.updateUser.mockResolvedValue({
        user_id: 30,
        is_active: false,
      });

      const { req, res, next } = createMockReqRes({
        user: adminUser,
        params: { id: '30' },
      });

      await userController.toggleStatus(req, res, next);
      expect(res.statusCode).toBe(200);
      expect(res.bodyData.data.is_active).toBe(false);
    });
  });
});
