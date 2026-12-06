'use strict';

const verificationService = require('../src/services/verificationService');
const db = require('../src/integrations/supabase/db');
const { getClientWithAuth, supabaseAdmin } = require('../src/integrations/supabase/client');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/client', () => {
  const mockRpc = jest.fn();
  return {
    supabase: {},
    supabaseAdmin: {
      rpc: mockRpc,
    },
    getClientWithAuth: jest.fn(),
  };
});

describe('Workstream A: Verification RPC & Authentication Forwarding', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('JWT Context Forwarding & Client Selection', () => {
    test('forwards caller userToken via getClientWithAuth to preserve auth.uid() in PostgreSQL', async () => {
      const mockRpc = jest.fn().mockResolvedValue({
        data: { success: true, achievement_id: 10, status: 'Verified' },
        error: null,
      });

      getClientWithAuth.mockReturnValue({
        rpc: mockRpc,
      });

      const reviewerUser = {
        user_id: 1,
        role: ROLES.ADMIN,
      };

      // Actual signature: recordDecision({ achievementId, decision, remarks }, reviewerUser, userToken)
      const result = await verificationService.recordDecision(
        { achievementId: 10, decision: STATUS.VERIFIED, remarks: 'Approved by admin' },
        reviewerUser,
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid-jwt-token'
      );

      expect(getClientWithAuth).toHaveBeenCalledWith('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid-jwt-token');
      expect(mockRpc).toHaveBeenCalledWith('decide_achievement_verification', {
        p_achievement_id: 10,
        p_decision: STATUS.VERIFIED,
        p_remarks: 'Approved by admin',
      });
      expect(result).toEqual({ success: true, achievement_id: 10, status: 'Verified' });
    });

    test('falls back to supabaseAdmin.rpc when no userToken is provided', async () => {
      supabaseAdmin.rpc.mockResolvedValue({
        data: { success: true, achievement_id: 12, status: 'Verified' },
        error: null,
      });

      const reviewerUser = {
        user_id: 1,
        role: ROLES.ADMIN,
      };

      const result = await verificationService.recordDecision(
        { achievementId: 12, decision: STATUS.VERIFIED, remarks: null },
        reviewerUser
        // no userToken → falls back to supabaseAdmin
      );

      expect(getClientWithAuth).not.toHaveBeenCalled();
      expect(supabaseAdmin.rpc).toHaveBeenCalledWith('decide_achievement_verification', {
        p_achievement_id: 12,
        p_decision: STATUS.VERIFIED,
        p_remarks: null,
        p_reviewer_user_id: 1,
      });
      expect(result).toEqual({ success: true, achievement_id: 12, status: 'Verified' });
    });

    test('passes coordinator reviewer user_id for service-role call without JWT and maps RPC errors cleanly', async () => {
      db.getCoordinatorCategory.mockResolvedValue({ coordinator_id: 7, category_id: 1 });
      db.getAchievementById.mockResolvedValue({ achievement_id: 50, category_id: 1, status: STATUS.PENDING });
      supabaseAdmin.rpc.mockResolvedValueOnce({
        data: null,
        error: { code: '25006', message: 'Achievement 50 is already Verified.' },
      });

      await expect(
        verificationService.recordDecision(
          { achievementId: 50, decision: STATUS.VERIFIED, remarks: 'OK' },
          { user_id: 7, role: ROLES.COORDINATOR }
        )
      ).rejects.toMatchObject({ statusCode: 409 });

      expect(supabaseAdmin.rpc).toHaveBeenCalledWith('decide_achievement_verification', {
        p_achievement_id: 50,
        p_decision: STATUS.VERIFIED,
        p_remarks: 'OK',
        p_reviewer_user_id: 7,
      });
    });

    test('does not fall back silently to insecure direct updates when RPC is missing (PGRST202)', async () => {
      supabaseAdmin.rpc.mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.decide_achievement_verification' },
      });

      await expect(
        verificationService.recordDecision(
          { achievementId: 55, decision: STATUS.VERIFIED, remarks: 'OK' },
          { user_id: 1, role: ROLES.ADMIN }
        )
      ).rejects.toMatchObject({ statusCode: 503 });

      expect(db.recordVerification).not.toHaveBeenCalled();
    });
  });

  describe('Coordinator Scoping & Security Enforcement', () => {
    test('blocks coordinator if no category is assigned to them', async () => {
      db.getCoordinatorCategory.mockResolvedValue(null);

      const reviewerUser = {
        user_id: 5,
        role: ROLES.COORDINATOR,
      };

      await expect(
        verificationService.recordDecision(
          { achievementId: 20, decision: STATUS.VERIFIED },
          reviewerUser,
          'valid-token'
        )
      ).rejects.toMatchObject({
        message: expect.stringContaining('No category assigned to you'),
        statusCode: 403,
      });
    });

    test('blocks coordinator from verifying achievements outside assigned category', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        category_id: 1, // Technical
        coordinator_id: 5,
      });

      db.getAchievementById.mockResolvedValue({
        achievement_id: 25,
        category_id: 2, // Sports
        status: STATUS.PENDING,
      });

      const reviewerUser = {
        user_id: 5,
        role: ROLES.COORDINATOR,
      };

      await expect(
        verificationService.recordDecision(
          { achievementId: 25, decision: STATUS.VERIFIED },
          reviewerUser,
          'valid-token'
        )
      ).rejects.toMatchObject({
        message: expect.stringContaining('Unauthorized: This achievement belongs to a category not assigned to you'),
        statusCode: 403,
      });
    });

    test('allows coordinator to verify pending achievement in their assigned category', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        category_id: 1, // Technical
        coordinator_id: 5,
      });

      db.getAchievementById.mockResolvedValue({
        achievement_id: 30,
        category_id: 1, // Technical
        status: STATUS.PENDING,
      });

      const mockRpc = jest.fn().mockResolvedValue({
        data: { success: true, achievement_id: 30, status: STATUS.VERIFIED },
        error: null,
      });

      getClientWithAuth.mockReturnValue({
        rpc: mockRpc,
      });

      const reviewerUser = {
        user_id: 5,
        role: ROLES.COORDINATOR,
      };

      const result = await verificationService.recordDecision(
        { achievementId: 30, decision: STATUS.VERIFIED, remarks: 'Criteria met' },
        reviewerUser,
        'valid-coord-token'
      );

      expect(result).toEqual({ success: true, achievement_id: 30, status: STATUS.VERIFIED });
    });

    test('rejects without remarks triggers validation error', async () => {
      const reviewerUser = {
        user_id: 1,
        role: ROLES.ADMIN,
      };

      await expect(
        verificationService.recordDecision(
          { achievementId: 35, decision: STATUS.REJECTED, remarks: '' },
          reviewerUser,
          'valid-admin-token'
        )
      ).rejects.toMatchObject({
        message: expect.stringContaining('Coordinator remarks are MANDATORY when rejecting an achievement'),
        statusCode: 400,
      });
    });
  });
});
