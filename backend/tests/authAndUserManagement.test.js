'use strict';

const authService = require('../src/services/authService');
const userService = require('../src/services/userService');
const db = require('../src/integrations/supabase/db');
const { supabaseAdmin } = require('../src/integrations/supabase/client');
const { ROLES } = require('../src/constants/roles');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/client', () => {
  return {
    supabase: {},
    supabaseAdmin: {
      auth: {
        signInWithPassword: jest.fn(),
        resetPasswordForEmail: jest.fn(),
        admin: {
          updateUserById: jest.fn(),
        },
      },
    },
    getClientWithAuth: jest.fn(),
  };
});

describe('Frontend-Aligned Authentication & User Account Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Password Change & Reset Flows', () => {
    test('changePassword verifies old password and updates password via Supabase Auth admin API', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 10,
        email: 'student@sode-edu.in',
        auth_id: 'auth-uuid-10',
      });

      supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
        data: { session: {} },
        error: null,
      });

      supabaseAdmin.auth.admin.updateUserById.mockResolvedValue({
        data: { user: {} },
        error: null,
      });

      const result = await authService.changePassword(
        10,
        'OldPassword@123',
        'NewSecurePassword@456',
        'student@sode-edu.in',
        'valid-jwt-token'
      );

      expect(supabaseAdmin.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'student@sode-edu.in',
        password: 'OldPassword@123',
      });
      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith('auth-uuid-10', {
        password: 'NewSecurePassword@456',
      });
      expect(result.success).toBe(true);
    });

    test('changePassword rejects if old password is incorrect', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 10,
        email: 'student@sode-edu.in',
        auth_id: 'auth-uuid-10',
      });

      supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
        data: { session: null },
        error: new Error('Invalid credentials'),
      });

      await expect(
        authService.changePassword(10, 'WrongPassword', 'NewSecurePassword@456', 'student@sode-edu.in')
      ).rejects.toMatchObject({
        message: 'Current password is incorrect.',
        statusCode: 401,
      });
    });

    test('requestPasswordReset sends reset email for registered account without leaking user existence', async () => {
      db.getUserByEmail.mockResolvedValue({
        user_id: 15,
        email: 'registered@sode-edu.in',
      });
      supabaseAdmin.auth.resetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null,
      });

      const result = await authService.requestPasswordReset('registered@sode-edu.in');
      expect(supabaseAdmin.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'registered@sode-edu.in',
        expect.objectContaining({
          redirectTo: expect.stringContaining('/auth/callback'),
        })
      );
      expect(result.success).toBe(true);
    });

    test('adminResetPassword allows Admin to reset password directly via admin API', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 25,
        name: 'Kavya Rao',
        auth_id: 'auth-uuid-25',
      });
      supabaseAdmin.auth.admin.updateUserById.mockResolvedValue({
        data: {},
        error: null,
      });

      const adminActor = { user_id: 1, role: ROLES.ADMIN };
      const result = await authService.adminResetPassword(25, 'Password@123', adminActor);

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith('auth-uuid-25', {
        password: 'Password@123',
      });
      expect(result.success).toBe(true);
    });

    test('adminResetPassword blocks non-admins', async () => {
      const studentActor = { user_id: 10, role: ROLES.STUDENT };
      await expect(
        authService.adminResetPassword(25, 'Password@123', studentActor)
      ).rejects.toMatchObject({
        message: expect.stringContaining('Unauthorized'),
        statusCode: 403,
      });
    });
  });

  describe('User Status & Role Normalization', () => {
    test('toggleUserStatus toggles active state', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 30,
        is_active: true,
      });
      db.updateUser.mockResolvedValue({
        user_id: 30,
        is_active: false,
      });

      const adminActor = { user_id: 1, role: ROLES.ADMIN };
      const updated = await userService.toggleUserStatus(30, adminActor);

      expect(db.updateUser).toHaveBeenCalledWith(30, { is_active: false });
      expect(updated.is_active).toBe(false);
    });

    test('toggleUserStatus blocks non-admin', async () => {
      const facultyActor = { user_id: 2, role: ROLES.FACULTY };
      await expect(
        userService.toggleUserStatus(30, facultyActor)
      ).rejects.toThrow('Unauthorized: Only administrators can toggle account activation status.');
    });
  });

  describe('Profile Department & Photo Enrichment', () => {
    test('getCurrentUserProfile resolves department and dept_name from db.getDepartments using dept_id', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 54,
        name: 'DEMO_Aarav Kini',
        role: ROLES.STUDENT,
        dept_id: 3,
        photo_file_id: null,
        is_active: true,
      });
      db.getDepartments.mockResolvedValue([
        { dept_id: 2, dept_name: 'AI-DS' },
        { dept_id: 3, dept_name: 'CSE' },
      ]);

      const profile = await authService.getCurrentUserProfile(54);
      expect(profile.dept_id).toBe(3);
      expect(profile.dept_name).toBe('CSE');
      expect(profile.department).toBe('CSE');
    });

    test('getCurrentUserProfile preserves pre-joined department and dept_name without extra lookup', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 56,
        name: 'DEMO_Kiran Nayak',
        role: ROLES.STUDENT,
        dept_id: 2,
        dept_name: 'AI-DS',
        department: 'AI-DS',
        photo_file_id: null,
        is_active: true,
      });

      const profile = await authService.getCurrentUserProfile(56);
      expect(profile.dept_id).toBe(2);
      expect(profile.dept_name).toBe('AI-DS');
      expect(profile.department).toBe('AI-DS');
    });
  });
});
