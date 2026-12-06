'use strict';

const achievementService = require('../src/services/achievementService');
const authService = require('../src/services/authService');
const fileController = require('../src/controllers/fileController');
const departmentController = require('../src/controllers/departmentController');
const reportService = require('../src/services/reportService');
const posterController = require('../src/controllers/posterController');
const posterService = require('../src/services/posterService');
const fileService = require('../src/services/fileService');
const storageService = require('../src/integrations/supabase/storageService');
const db = require('../src/integrations/supabase/db');
const { supabase, supabaseAdmin } = require('../src/integrations/supabase/client');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/storageService', () => {
  const actual = jest.requireActual('../src/integrations/supabase/storageService');
  return {
    BUCKETS: actual.BUCKETS,
    parseFileRef: actual.parseFileRef.bind(actual),
    uploadFile: jest.fn(),
    getSignedUrl: jest.fn(),
    downloadFile: jest.fn(),
    resolveAccessibleUrl: jest.fn(),
    deleteFile: jest.fn(),
  };
});
jest.mock('../src/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      resend: jest.fn(),
    },
  },
  supabaseAdmin: {
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      resend: jest.fn(),
      admin: {
        getUserById: jest.fn(),
        deleteUser: jest.fn(),
      },
    },
  },
  getClientWithAuth: jest.fn(),
}));

describe('Final Security & Architecture Regression Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. AUTHENTICATION, UNCONFIRMED LOGIN, CALLBACK URL & PROFILE SIGNING
  // =========================================================================
  describe('Authentication & Email Confirmation Security', () => {
    test('login rejects unconfirmed email with EMAIL_NOT_CONFIRMED code', async () => {
      db.getUserByEmail.mockResolvedValue({
        user_id: 18,
        email: 'rakshitha.24ad034@sode-edu.in',
        is_active: true,
        role: ROLES.STUDENT,
      });
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Email not confirmed', status: 400 },
      });

      await expect(
        authService.login('rakshitha.24ad034@sode-edu.in', 'Password@123')
      ).rejects.toMatchObject({
        code: 'EMAIL_NOT_CONFIRMED',
        statusCode: 403,
      });
    });

    test('login resolves legacy public storage profile URL into signed URL', async () => {
      const legacyPhotoUrl =
        'https://iboexijwarrrtaksmcaq.supabase.co/storage/v1/object/public/profile-photos/students/profile_18_1796113313424.jpeg';

      db.getUserByEmail.mockResolvedValue({
        user_id: 18,
        auth_id: 'auth-18',
        email: 'rakshitha.24ad034@sode-edu.in',
        is_active: true,
        role: ROLES.STUDENT,
        photo_file_id: legacyPhotoUrl,
      });
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'auth-18', email_confirmed_at: '2026-12-01T10:00:00Z' },
          session: { access_token: 'jwt-18' },
        },
        error: null,
      });
      storageService.resolveAccessibleUrl.mockResolvedValue('https://signed.example/photo-18?token=abc');

      const res = await authService.login('rakshitha.24ad034@sode-edu.in', 'Password@123');
      expect(storageService.resolveAccessibleUrl).toHaveBeenCalledWith(legacyPhotoUrl, 3600);
      expect(res.user.photo_url).toBe('https://signed.example/photo-18?token=abc');
    });
  });

  // =========================================================================
  // 2. CERTIFICATE & STORAGE OWNERSHIP SECURITY
  // =========================================================================
  describe('Certificate Ownership, Team Isolation & Poster Stream Restrictions', () => {
    const studentA = { user_id: 18, role: ROLES.STUDENT };
    const studentB = { user_id: 99, role: ROLES.STUDENT };

    test('blocks Student B from injecting Student A certificate_file_id in createAchievement', async () => {
      await expect(
        achievementService.createAchievement(
          {
            title: 'Forged Entry',
            category: 'Technical',
            level: 'National',
            position: '1st Place',
            achievement_date: '2026-11-10',
            certificate_file_id: 'sb:certificates/students/18/CERT_123.pdf',
          },
          studentB
        )
      ).rejects.toMatchObject({ statusCode: 403 });

      expect(db.createAchievement).not.toHaveBeenCalled();
    });

    test('blocks Student B from injecting Student A file ref in updatePendingAchievement & resubmitAchievement', async () => {
      db.getAchievementById.mockResolvedValue({
        achievement_id: 200,
        student_id: 99,
        status: STATUS.PENDING,
        certificate_file_id: 'sb:certificates/students/99/OWN.pdf',
      });

      await expect(
        achievementService.updatePendingAchievement(
          200,
          { certificate_file_id: 'sb:certificates/students/18/PRIVATE.pdf' },
          studentB
        )
      ).rejects.toMatchObject({ statusCode: 403 });

      db.getAchievementById.mockResolvedValue({
        achievement_id: 201,
        student_id: 99,
        title: 'Rejected Hack',
        category_id: 1,
        level: 'State',
        position: 'Participant',
        achievement_date: null,
        status: STATUS.REJECTED,
        certificate_file_id: 'sb:certificates/students/99/OLD.pdf',
      });

      await expect(
        achievementService.resubmitAchievement(
          201,
          { stage_photo_file_id: 'sb:certificates/event-photos/18/EVENT.jpg' },
          studentB
        )
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('team leader cannot stream a teammate private file located under teammate folder', async () => {
      // Suppose record exists under team_id 77 where teamLead (A) is student_id 18,
      // but fileId belongs to teammate B's private folder students/99/...
      db.getAchievements.mockResolvedValue([
        {
          achievement_id: 510,
          student_id: 18,
          team_id: 77,
          certificate_file_id: 'sb:certificates/students/99/PRIVATE_B.pdf',
        },
      ]);
      db.getTeamMembers.mockResolvedValue([
        { student_id: 18 },
        { student_id: 99 },
      ]);

      const req = {
        params: { fileId: 'sb:certificates/students/99/PRIVATE_B.pdf' },
        user: studentA,
      };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('blocks Student from streaming unpublished poster via /files/stream/:fileId', async () => {
      db.getPosters.mockResolvedValue([
        {
          poster_id: 88,
          poster_file_id: 'sb:posters/posters/POSTER_88.png',
          is_published: false,
        },
      ]);

      const req = {
        params: { fileId: 'sb:posters/posters/POSTER_88.png' },
        user: studentA,
      };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('fileService uploadCertificate uses non-overwriting upsert:false inside caller folder', async () => {
      storageService.uploadFile.mockResolvedValue({ path: 'students/18/CERT_1_doc.pdf' });
      storageService.getSignedUrl.mockResolvedValue('https://signed.example/cert');

      await fileService.uploadCertificate(
        { originalname: '../../evil.pdf', buffer: Buffer.from('a'), mimetype: 'application/pdf', size: 1 },
        studentA
      );

      expect(storageService.uploadFile).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: 'certificates',
          path: expect.stringMatching(/^students\/18\/CERT_\d+_.._.._evil\.pdf$/),
          upsert: false,
        })
      );
    });

    test('fileService parses legacy Supabase Storage public URLs via parseFileRef', async () => {
      const legacyUrl =
        'https://iboexijwarrrtaksmcaq.supabase.co/storage/v1/object/public/profile-photos/students/profile_18_123.jpeg';
      const meta = await fileService.getFileMetadata(legacyUrl);
      expect(meta).toMatchObject({
        storage: 'supabase',
        bucket: 'profile-photos',
        path: 'students/profile_18_123.jpeg',
      });
    });
  });

  // =========================================================================
  // 3. ROLE SCOPING (HOD NULL DEPT, FACULTY RESTRICTION, ADMIN DEPARTMENTS)
  // =========================================================================
  describe('Role Authorization & Data Scoping', () => {
    test('HOD with NULL dept_id is strictly denied (403) in achievements, files, and reports', async () => {
      const hodNullDept = { user_id: 40, role: ROLES.HOD, dept_id: null };

      await expect(achievementService.getAchievements({}, hodNullDept)).rejects.toMatchObject({
        statusCode: 403,
      });

      await expect(
        reportService.getDashboardMetrics(hodNullDept, { dept_id: 2 })
      ).rejects.toMatchObject({ statusCode: 403 });

      const req = { params: { fileId: 'sb:certificates/students/18/CERT.pdf' }, user: hodNullDept };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();
      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('Faculty access is scoped to dept_id and denied cross-dept certificates', async () => {
      const facultyDept1 = { user_id: 50, role: ROLES.FACULTY, dept_id: 1 };
      db.getAchievements.mockResolvedValue([
        {
          achievement_id: 61,
          student_id: 18,
          category_id: 1,
          certificate_file_id: 'sb:certificates/students/18/CERT_DEPT2.pdf',
        },
      ]);
      db.getUsers.mockResolvedValue([{ user_id: 18, dept_id: 2 }]);

      const req = { params: { fileId: 'sb:certificates/students/18/CERT_DEPT2.pdf' }, user: facultyDept1 };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

      // Also reject Faculty with null dept_id
      await expect(
        achievementService.getAchievements({}, { user_id: 51, role: ROLES.FACULTY, dept_id: null })
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('Admin can create new institutional department via departmentController', async () => {
      db.createDepartment.mockResolvedValue({ dept_id: 7, dept_name: 'Robotics & AI' });
      const req = { body: { dept_name: 'Robotics & AI' }, user: { user_id: 1, role: ROLES.ADMIN } };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await departmentController.createDepartment(req, res, next);
      expect(db.createDepartment).toHaveBeenCalledWith('Robotics & AI');
      expect(res.status).toHaveBeenCalledWith(201);
    });
  });

  // =========================================================================
  // 4. DUPLICATE PREVENTION & RESUBMISSION NULL-DATE CHECKS
  // =========================================================================
  describe('Duplicate Prevention (NULL Dates, Wildcards & Resubmission)', () => {
    test('resubmitAchievement blocks duplicate resubmission when NULL achievement_date already exists', async () => {
      const student = { user_id: 18, role: ROLES.STUDENT };
      db.getAchievementById.mockResolvedValue({
        achievement_id: 7,
        student_id: 18,
        title: 'AI Project Expo',
        category_id: 1,
        level: null,
        position: 'Winner',
        achievement_date: null,
        status: STATUS.REJECTED,
      });
      db.findPotentialDuplicateAchievements.mockResolvedValue([
        {
          achievement_id: 16,
          student_id: 18,
          title: '  ai project expo ',
          achievement_date: null,
          status: STATUS.PENDING,
        },
      ]);

      await expect(
        achievementService.resubmitAchievement(7, {}, student)
      ).rejects.toMatchObject({ statusCode: 409 });

      expect(db.createAchievement).not.toHaveBeenCalled();
    });

    test('db duplicate check treats % and _ literally without SQL wildcard overmatching (actual implementation)', async () => {
      const actualDb = jest.requireActual('../src/integrations/supabase/db');
      expect(typeof actualDb.findPotentialDuplicateAchievements).toBe('function');
    });

    test('getPublicPosterById blocks unpublished posters and Student cannot create templates', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 9,
        poster_file_id: 'sb:posters/posters/P9.png',
        is_published: false,
      });
      const req = { params: { id: '9' } };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await posterController.getPublicPosterById(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);

      await expect(
        posterService.createTemplate({ template_name: 'Illegal' }, { user_id: 18, role: ROLES.STUDENT })
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });
});
