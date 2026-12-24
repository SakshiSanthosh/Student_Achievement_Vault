'use strict';

const posterService = require('../src/services/posterService');
const reportService = require('../src/services/reportService');
const db = require('../src/integrations/supabase/db');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');

describe('Poster Management & Scoped Reporting Workflows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Poster Service (Public Access, Creation & Deletion)', () => {
    test('getPosterById retrieves a poster by ID successfully', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 10,
        achievement_id: 5,
        is_published: true,
        template_id: 2,
      });

      const adminUser = { user_id: 1, role: ROLES.ADMIN };
      const poster = await posterService.getPosterById(10, adminUser);
      expect(poster.poster_id).toBe(10);
      expect(db.getPosterById).toHaveBeenCalledWith(10);
    });

    test('getPosterById throws 404 if poster not found', async () => {
      db.getPosterById.mockResolvedValue(null);

      const adminUser = { user_id: 1, role: ROLES.ADMIN };
      await expect(posterService.getPosterById(999, adminUser)).rejects.toMatchObject({
        message: expect.stringContaining('Poster with ID 999 not found'),
        statusCode: 404,
      });
    });

    test('deletePoster calls db.deletePoster after confirming poster exists', async () => {
      // db.getPosterById must resolve so the existence check passes
      db.getPosterById.mockResolvedValue({
        poster_id: 10,
        generated_by: 3,
        is_published: false,
      });
      db.deletePoster.mockResolvedValue({ success: true, poster_id: 10 });

      const adminUser = { user_id: 1, role: ROLES.ADMIN };
      const result = await posterService.deletePoster(10, adminUser);

      expect(db.getPosterById).toHaveBeenCalledWith(10);
      expect(db.deletePoster).toHaveBeenCalledWith(10);
      expect(result).toEqual({ success: true, poster_id: 10 });
    });

    test('blocks non-coordinator/admin from deleting posters', async () => {
      const studentUser = { user_id: 5, role: ROLES.STUDENT };

      await expect(posterService.deletePoster(10, studentUser)).rejects.toMatchObject({
        message: expect.stringContaining('Unauthorized'),
        statusCode: 403,
      });
    });

    test('blocks poster generation if linked achievement is not VERIFIED', async () => {
      db.getCoordinatorCategory.mockResolvedValue({ coordinator_id: 3, category_id: 1 });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 42,
        category_id: 1,
        status: STATUS.PENDING,
      });

      const coordinatorUser = { user_id: 3, role: ROLES.COORDINATOR };

      await expect(
        posterService.savePoster({ achievement_id: 42, template_id: 1 }, coordinatorUser)
      ).rejects.toMatchObject({
        message: expect.stringContaining("Only 'Verified' achievements can be featured on posters"),
        statusCode: 409,
      });
    });

    test('links multiple verified achievements when achievement_ids array is provided', async () => {
      db.getCoordinatorCategory.mockResolvedValue({ coordinator_id: 3, category_id: 1 });
      db.getAchievementById.mockImplementation(async (id) => ({
        achievement_id: id,
        category_id: 1,
        status: STATUS.VERIFIED,
      }));
      db.createPoster.mockResolvedValue({
        poster_id: 55,
        achievement_id: 11,
        template_id: 1,
        generated_by: 3,
      });
      db.linkPosterAchievement.mockResolvedValue({ id: 1 });

      const coordinatorUser = { user_id: 3, role: ROLES.COORDINATOR };
      const saved = await posterService.savePoster(
        { achievement_ids: [11, 12], template_id: 1, edit_data: { headline: 'Team Win' } },
        coordinatorUser
      );

      expect(db.createPoster).toHaveBeenCalledWith(
        expect.objectContaining({ achievement_id: 11, template_id: 1 })
      );
      expect(db.linkPosterAchievement).toHaveBeenCalledTimes(2);
      expect(db.linkPosterAchievement).toHaveBeenCalledWith(55, 11);
      expect(db.linkPosterAchievement).toHaveBeenCalledWith(55, 12);
      expect(saved.achievement_ids).toEqual([11, 12]);
    });

    test('allows coordinator to create, toggle, and delete poster templates', async () => {
      const coordinatorUser = { user_id: 3, role: ROLES.COORDINATOR };
      db.createPosterTemplate.mockResolvedValue({
        template_id: 9,
        template_name: 'Dept Honors',
        is_active: true,
      });
      db.getPosterTemplateById.mockResolvedValue({
        template_id: 9,
        template_name: 'Dept Honors',
        is_active: true,
      });
      db.updatePosterTemplate.mockResolvedValue({
        template_id: 9,
        template_name: 'Dept Honors',
        is_active: false,
      });
      db.deletePosterTemplate.mockResolvedValue(true);

      const created = await posterService.createTemplate({ template_name: 'Dept Honors' }, coordinatorUser);
      expect(created.template_id).toBe(9);

      const toggled = await posterService.toggleTemplateStatus(9, coordinatorUser);
      expect(toggled.is_active).toBe(false);

      const deleted = await posterService.deleteTemplate(9, coordinatorUser);
      expect(deleted).toBe(true);
    });
  });

  describe('Report Service (Role-based Scoping)', () => {
    const mockAchievements = [
      { achievement_id: 1, status: STATUS.VERIFIED, category_id: 1, level: 'National', dept_id: 1 },
      { achievement_id: 2, status: STATUS.PENDING, category_id: 1, level: 'State', dept_id: 1 },
      { achievement_id: 3, status: STATUS.REJECTED, category_id: 2, level: 'College', dept_id: 2 },
    ];

    test('scopes dashboard metrics to department for HOD', async () => {
      db.getAchievements.mockResolvedValue([mockAchievements[0], mockAchievements[1]]);

      const hodUser = {
        user_id: 20,
        role: ROLES.HOD,
        dept_id: 1,
      };

      const metrics = await reportService.getDashboardMetrics(hodUser);

      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ dept_id: 1 })
      );
      expect(metrics.total).toBe(2);
      expect(metrics.byStatus.verified).toBe(1);
      expect(metrics.byStatus.pending).toBe(1);
    });

    test('scopes dashboard metrics to assigned category for Coordinator', async () => {
      db.getCoordinatorCategory.mockResolvedValue({
        coordinator_id: 30,
        category_id: 1,
      });
      db.getAchievements.mockResolvedValue([mockAchievements[0], mockAchievements[1]]);

      const coordUser = {
        user_id: 30,
        role: ROLES.COORDINATOR,
      };

      const metrics = await reportService.getDashboardMetrics(coordUser);

      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 1 })
      );
      expect(metrics.total).toBe(2);
      expect(metrics.byCategory.Technical).toBe(2);
    });

    test('scopes dashboard metrics to own student_id for Student', async () => {
      db.getAchievements.mockResolvedValue([mockAchievements[0]]);

      const studentUser = {
        user_id: 101,
        role: ROLES.STUDENT,
      };

      const metrics = await reportService.getDashboardMetrics(studentUser);

      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ student_id: 101 })
      );
      expect(metrics.total).toBe(1);
    });
  });
});
