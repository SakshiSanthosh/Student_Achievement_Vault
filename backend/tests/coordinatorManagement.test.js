'use strict';

const coordinatorService = require('../src/services/coordinatorService');
const verificationService = require('../src/services/verificationService');
const { CATEGORIES, resolveCategoryId, resolveCategoryName } = require('../src/constants/categories');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');
const db = require('../src/integrations/supabase/db');

// Mock db methods for unit testing business logic & security rules
jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/client', () => ({
  supabase: {},
  supabaseAdmin: {
    rpc: jest.fn(),
  },
}));

describe('Dynamic Coordinator Management & Category Scoping', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Category Resolution & Constraints', () => {
    test('strictly maps all 5 official categories', () => {
      expect(CATEGORIES[1]).toBe('Technical');
      expect(CATEGORIES[2]).toBe('Sports');
      expect(CATEGORIES[3]).toBe('Cultural');
      expect(CATEGORIES[4]).toBe('Academic');
      expect(CATEGORIES[5]).toBe('Other');
    });

    test('resolves category IDs case-insensitively and by keyword', () => {
      expect(resolveCategoryId('Technical')).toBe(1);
      expect(resolveCategoryId('technical')).toBe(1);
      expect(resolveCategoryId('sports')).toBe(2);
      expect(resolveCategoryId('cultural')).toBe(3);
      expect(resolveCategoryId('academic')).toBe(4);
      expect(resolveCategoryId('other')).toBe(5);
      expect(resolveCategoryId('999')).toBeNull();
    });
  });

  describe('Admin Coordinator Assignment (getAllAssignments & assignCategory)', () => {
    test('getAllAssignments returns all 5 categories with assignment status', async () => {
      db.getCoordinatorCategories.mockResolvedValue([
        {
          assignment_id: 10,
          coordinator_id: 101,
          category_id: 1, // Technical
          assigned_by: 1,
          assigned_at: '2026-11-20T10:00:00Z',
          users: {
            user_id: 101,
            name: 'Dr. Renita Sharon Monis',
            email: 'renita@sode-edu.in',
            usn_or_emp_id: 'EMP-101',
            role: 'Coordinator',
            is_active: true,
          },
        },
      ]);

      const result = await coordinatorService.getAllAssignments();
      expect(result).toHaveLength(5);

      const tech = result.find(c => c.category_id === 1);
      expect(tech.category_name).toBe('Technical');
      expect(tech.is_assigned).toBe(true);
      expect(tech.coordinator.name).toBe('Dr. Renita Sharon Monis');

      const sports = result.find(c => c.category_id === 2);
      expect(sports.category_name).toBe('Sports');
      expect(sports.is_assigned).toBe(false);
      expect(sports.coordinator).toBeNull();
    });

    test('assignCategory prevents assigning inactive users', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 202,
        name: 'Inactive Faculty',
        is_active: false,
        role: 'Coordinator',
      });

      await expect(
        coordinatorService.assignCategory(202, 1, 1)
      ).rejects.toThrow(/Cannot assign inactive user/);
    });

    test('assignCategory automatically promotes Faculty to Coordinator role', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 303,
        name: 'Prof. Sandesh Kumar',
        is_active: true,
        role: 'Faculty',
      });
      db.updateUser.mockResolvedValue({ user_id: 303, role: 'Coordinator' });
      db.assignCoordinatorCategory.mockResolvedValue({
        assignment_id: 55,
        coordinator_id: 303,
        category_id: 2,
        assigned_by: 1,
        assigned_at: '2026-11-21T12:00:00Z',
      });

      const res = await coordinatorService.assignCategory(303, 2, 1);
      expect(db.updateUser).toHaveBeenCalledWith(303, { role: 'Coordinator' });
      expect(res.category_name).toBe('Sports');
      expect(res.coordinator.name).toBe('Prof. Sandesh Kumar');
    });

    test('reassigning a category immediately replaces the old assignment', async () => {
      db.getUserById.mockResolvedValue({
        user_id: 404,
        name: 'New Coordinator',
        is_active: true,
        role: 'Coordinator',
      });
      db.assignCoordinatorCategory.mockResolvedValue({
        assignment_id: 99,
        coordinator_id: 404,
        category_id: 1,
        assigned_by: 1,
        assigned_at: '2026-11-21T12:05:00Z',
      });

      const res = await coordinatorService.assignCategory(404, 1, 1);
      expect(db.assignCoordinatorCategory).toHaveBeenCalledWith(404, 1, 1);
      expect(res.coordinator.user_id).toBe(404);
    });
  });

  describe('Verification Queue Scoping & Decision Enforcement', () => {
    test('Coordinator without active assignment is blocked from verification queue', async () => {
      db.getCoordinatorCategory.mockResolvedValue(null);

      const unassignedUser = { user_id: 999, role: 'Coordinator' };
      await expect(
        verificationService.getPendingVerifications(unassignedUser)
      ).rejects.toThrow(/No category assigned to you/);
    });

    test('Coordinator sees only achievements matching their assigned category', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        assignment_id: 1,
        coordinator_id: 101,
        category_id: 1, // Technical
      });
      db.getAchievements.mockResolvedValue([
        { achievement_id: 10, title: 'Hackathon Win', category_id: 1, status: 'Pending' },
      ]);

      const coordinatorUser = { user_id: 101, role: 'Coordinator' };
      const queue = await verificationService.getPendingVerifications(coordinatorUser);

      expect(db.getAchievements).toHaveBeenCalledWith({
        status: STATUS.PENDING,
        category_id: 1,
      });
      expect(queue).toHaveLength(1);
      expect(queue[0].category_id).toBe(1);
    });

    test('Coordinator is blocked from deciding on achievement outside their category', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        assignment_id: 1,
        coordinator_id: 101,
        category_id: 1, // Technical
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 20,
        category_id: 2, // Sports
        status: 'Pending',
      });

      const coordinatorUser = { user_id: 101, role: 'Coordinator' };
      await expect(
        verificationService.recordDecision(
          { achievementId: 20, decision: 'Verified', remarks: 'Good job' },
          coordinatorUser
        )
      ).rejects.toThrow(/belongs to a category not assigned to you/);
    });

    test('Rejection strictly requires non-empty remarks', async () => {
      const coordinatorUser = { user_id: 101, role: 'Coordinator' };
      await expect(
        verificationService.recordDecision(
          { achievementId: 10, decision: 'Rejected', remarks: '' },
          coordinatorUser
        )
      ).rejects.toThrow(/remarks are MANDATORY when rejecting/i);
    });
  });
});
