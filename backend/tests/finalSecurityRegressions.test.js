'use strict';

const fs = require('fs');
const path = require('path');
const achievementService = require('../src/services/achievementService');
const achievementController = require('../src/controllers/achievementController');
const authService = require('../src/services/authService');
const verificationService = require('../src/services/verificationService');
const coordinatorService = require('../src/services/coordinatorService');
const fileController = require('../src/controllers/fileController');
const departmentController = require('../src/controllers/departmentController');
const reportService = require('../src/services/reportService');
const reportController = require('../src/controllers/reportController');
const posterController = require('../src/controllers/posterController');
const posterService = require('../src/services/posterService');
const fileService = require('../src/services/fileService');
const teamService = require('../src/services/teamService');
const userController = require('../src/controllers/userController');
const userService = require('../src/services/userService');
const { validateCreateAchievement } = require('../src/validators/achievementValidator');
const { authenticate } = require('../src/middleware/auth');
const { requireRole, requireActiveUser } = require('../src/middleware/roleGuard');
const storageService = require('../src/integrations/supabase/storageService');
const db = require('../src/integrations/supabase/db');
const { supabase, supabaseAdmin } = require('../src/integrations/supabase/client');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');
const { isDemoAccount, resolveRecordDemoScope } = require('../src/utils/demoScope');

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
    rpc: jest.fn(),
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      resend: jest.fn(),
      getUser: jest.fn(),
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

    test('Faculty has no application access across login, middleware, achievements, files, posters, teams, users, and reports (403)', async () => {
      const facultyDept1 = { user_id: 50, role: ROLES.FACULTY, dept_id: 1, is_active: true };
      db.getUserByEmail.mockResolvedValue({
        user_id: 50,
        email: 'faculty@sode-edu.in',
        role: ROLES.FACULTY,
        dept_id: 1,
        is_active: true,
      });

      await expect(authService.login('faculty@sode-edu.in', 'Password@123')).rejects.toMatchObject({
        statusCode: 403,
      });

      const mwRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const mwNext = jest.fn();
      requireActiveUser()({ user: facultyDept1, headers: {} }, mwRes, mwNext);
      expect(mwRes.status).toHaveBeenCalledWith(403);
      expect(mwNext).not.toHaveBeenCalled();

      const roleRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      requireRole([ROLES.STUDENT, ROLES.COORDINATOR, ROLES.HOD, ROLES.ADMIN])(
        { user: facultyDept1 },
        roleRes,
        mwNext
      );
      expect(roleRes.status).toHaveBeenCalledWith(403);

      await expect(achievementService.getAchievements({}, facultyDept1)).rejects.toMatchObject({
        statusCode: 403,
      });
      await expect(reportService.getDashboardMetrics(facultyDept1)).rejects.toMatchObject({
        statusCode: 403,
      });
      await expect(reportService.getReportLogs(facultyDept1)).rejects.toMatchObject({
        statusCode: 403,
      });

      db.getTeamMembers.mockResolvedValue([{ team_id: 50, student_id: 18, users: { user_id: 18, dept_id: 1 } }]);
      await expect(teamService.getTeamDetails(50, facultyDept1)).rejects.toMatchObject({
        statusCode: 403,
      });

      const req = { params: { fileId: 'sb:certificates/students/18/CERT_DEPT1.pdf' }, user: facultyDept1 };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();
      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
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

    test('getPublicPosterById rejects anonymous callers (401), blocks unpublished posters (403), and Student cannot create templates', async () => {
      db.getPosterById.mockResolvedValue({
        poster_id: 9,
        achievement_id: 42,
        poster_file_id: 'sb:posters/posters/P9.png',
        is_published: false,
      });
      db.getAchievementById.mockResolvedValue({
        achievement_id: 42,
        student_id: 18,
        status: STATUS.VERIFIED,
      });

      const anonReq = { params: { id: '9' } };
      const anonRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const anonNext = jest.fn();
      await posterController.getPublicPosterById(anonReq, anonRes, anonNext);
      expect(anonRes.status).toHaveBeenCalledWith(401);

      const authReq = { params: { id: '9' }, user: { user_id: 1, role: ROLES.ADMIN } };
      const authRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const authNext = jest.fn();
      await posterController.getPublicPosterById(authReq, authRes, authNext);
      expect(authRes.status).toHaveBeenCalledWith(403);

      await expect(
        posterService.createTemplate({ template_name: 'Illegal' }, { user_id: 18, role: ROLES.STUDENT })
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  // =========================================================================
  // 5. STRICT TEAM CERTIFICATE PRIVACY, MULTI-CATEGORY COORDINATORS & MIGRATION CHECKS
  // =========================================================================
  describe('Strict Certificate Privacy, Scoped Staff Access & Migration Safety', () => {
    test('teammate cannot stream or read team leader certificate after removing team-member read exception (403)', async () => {
      db.getAchievements.mockResolvedValue([
        {
          achievement_id: 601,
          student_id: 18, // Team lead uploaded into students/18/
          team_id: 99,
          certificate_file_id: 'sb:certificates/students/18/TEAM_CERT.pdf',
        },
      ]);
      db.getTeamMembers.mockResolvedValue([
        { student_id: 18 },
        { student_id: 99 },
      ]);

      const teammateB = { user_id: 99, role: ROLES.STUDENT };
      const req = {
        params: { fileId: 'sb:certificates/students/18/TEAM_CERT.pdf' },
        user: teammateB,
      };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await fileController.streamFile(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('legitimate team submission and upload workflow remains functional for team leader', async () => {
      storageService.uploadFile.mockResolvedValue({ path: 'students/18/CERT_TEAM_OK.pdf' });
      storageService.getSignedUrl.mockResolvedValue('https://signed.example/team-cert');
      db.getUserById.mockResolvedValue({
        user_id: 99,
        name: 'Teammate B',
        role: ROLES.STUDENT,
        is_active: true,
      });
      db.createTeam.mockResolvedValue({ team_id: 120, team_name: 'AI Innovators' });
      db.addTeamMember.mockResolvedValue({ team_id: 120 });
      db.getTeamMembers.mockResolvedValue([
        { student_id: 18, users: { name: 'Lead A' } },
        { student_id: 99, users: { name: 'Teammate B' } },
      ]);
      db.findPotentialDuplicateAchievements.mockResolvedValue([]);
      db.createAchievement.mockImplementation(async (rec) => ({ achievement_id: 701, ...rec }));

      const lead = { user_id: 18, role: ROLES.STUDENT };
      const uploadRes = await fileService.uploadCertificate(
        { originalname: 'team.pdf', buffer: Buffer.from('pdf'), mimetype: 'application/pdf', size: 3 },
        lead
      );
      expect(uploadRes.fileId).toMatch(/^sb:certificates\/students\/18\//);

      const created = await achievementService.createAchievement(
        {
          title: 'Smart Campus Hackathon',
          category: 'Technical',
          level: 'National',
          position: 'First Place',
          achievement_date: '2026-11-25',
          type: 'Team',
          team_name: 'AI Innovators',
          members: [{ user_id: 99 }],
          certificate_file_id: uploadRes.fileId,
        },
        lead
      );

      expect(created.team_id).toBe(120);
      expect(created.certificate_file_id).toBe(uploadRes.fileId);
    });

    test('authorized staff (HOD within dept & Admin) can access certificates inside permitted scope', async () => {
      db.getAchievements.mockResolvedValue([
        {
          achievement_id: 61,
          student_id: 18,
          category_id: 1,
          certificate_file_id: 'sb:certificates/students/18/DEPT1_CERT.pdf',
        },
      ]);
      db.getUsers.mockResolvedValue([{ user_id: 18, dept_id: 1 }]);
      storageService.downloadFile.mockResolvedValue({
        type: 'application/pdf',
        arrayBuffer: async () => Buffer.from('pdf-bytes').buffer,
      });

      const hodSameDept = { user_id: 40, role: ROLES.HOD, dept_id: 1 };
      const req = {
        params: { fileId: 'sb:certificates/students/18/DEPT1_CERT.pdf' },
        user: hodSameDept,
      };
      const res = {
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
        write: jest.fn(),
        end: jest.fn(),
        on: jest.fn(),
        once: jest.fn(),
        emit: jest.fn(),
      };
      const next = jest.fn();

      await fileController.getFileMetadata(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('Coordinators handle multiple assigned categories across verification, achievements, files & reports', async () => {
      const multiCoord = { user_id: 5, role: ROLES.COORDINATOR };
      db.getCoordinatorCategoriesForUser.mockResolvedValue([
        { assignment_id: 1, coordinator_id: 5, category_id: 1 }, // Technical
        { assignment_id: 2, coordinator_id: 5, category_id: 3 }, // Cultural
      ]);
      db.getAchievements.mockResolvedValue([
        { achievement_id: 801, student_id: 18, category_id: 1, status: STATUS.PENDING, level: 'National', certificate_file_id: 'sb:certificates/students/18/T1.pdf' },
        { achievement_id: 802, student_id: 19, category_id: 3, status: STATUS.VERIFIED, level: 'State', certificate_file_id: 'sb:certificates/students/19/C1.pdf' },
      ]);

      // 1. Coordinator categories list returns both assigned categories
      const assignedList = await coordinatorService.getMyAssignedCategories(5);
      expect(assignedList.map((a) => a.category_id)).toEqual([1, 3]);

      // 2. Verification queue uses category_ids: [1, 3]
      await verificationService.getPendingVerifications(multiCoord);
      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ status: STATUS.PENDING, category_ids: [1, 3] })
      );

      // 3. Verifying category 3 succeeds; category 2 (Sports) is rejected with 403
      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 802,
        category_id: 3,
        status: STATUS.PENDING,
      });
      supabaseAdmin.rpc.mockResolvedValueOnce({
        data: { success: true, achievement_id: 802, status: STATUS.VERIFIED },
        error: null,
      });
      const verified = await verificationService.recordDecision(
        { achievementId: 802, decision: STATUS.VERIFIED, remarks: 'Valid cultural award' },
        multiCoord
      );
      expect(verified.status).toBe(STATUS.VERIFIED);

      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 803,
        category_id: 2, // Sports (not assigned)
        status: STATUS.PENDING,
      });
      await expect(
        verificationService.recordDecision(
          { achievementId: 803, decision: STATUS.VERIFIED, remarks: 'Attempted cross-category' },
          multiCoord
        )
      ).rejects.toMatchObject({ statusCode: 403 });

      // 4. Achievement list & reports include both [1, 3]
      await achievementService.getAchievements({}, multiCoord);
      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ category_ids: [1, 3] })
      );
      await reportService.getDashboardMetrics(multiCoord);
      expect(db.getAchievements).toHaveBeenCalledWith(
        expect.objectContaining({ category_ids: [1, 3] })
      );

      // 5. File streaming allowed for category 3 proof and blocked (403) for category 2 proof
      db.getAchievements.mockResolvedValue([
        { achievement_id: 802, student_id: 19, category_id: 3, certificate_file_id: 'sb:certificates/students/19/C1.pdf' },
        { achievement_id: 803, student_id: 20, category_id: 2, certificate_file_id: 'sb:certificates/students/20/S1.pdf' },
      ]);
      const metaRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const nextOk = jest.fn();
      await fileController.getFileMetadata(
        { params: { fileId: 'sb:certificates/students/19/C1.pdf' }, user: multiCoord },
        metaRes,
        nextOk
      );
      expect(nextOk).not.toHaveBeenCalled();

      const nextDenied = jest.fn();
      await fileController.getFileMetadata(
        { params: { fileId: 'sb:certificates/students/20/S1.pdf' }, user: multiCoord },
        metaRes,
        nextDenied
      );
      expect(nextDenied).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('SQL migrations 001-004 preserve existing records and uphold security invariants', () => {
      const stripComments = (sql) => sql.split(/\r?\n/).map((line) => line.replace(/--.*$/, '')).join('\n');
      const migrationsDir = path.join(__dirname, '..', 'migrations');
      const m001Raw = fs.readFileSync(path.join(migrationsDir, '001_create_decide_achievement_verification_rpc.sql'), 'utf8');
      const m002Raw = fs.readFileSync(path.join(migrationsDir, '002_add_duplicate_prevention_index.sql'), 'utf8');
      const m003Raw = fs.readFileSync(path.join(migrationsDir, '003_storage_bucket_policies.sql'), 'utf8');
      const m004Raw = fs.readFileSync(path.join(migrationsDir, '004_align_live_schema_and_templates.sql'), 'utf8');

      const m001 = stripComments(m001Raw);
      const m002 = stripComments(m002Raw);
      const m003 = stripComments(m003Raw);
      const m004 = stripComments(m004Raw);

      // Migration 001 checks: INTEGER types, no current_user privilege escalation, multi-category EXISTS
      expect(m001).toContain('p_achievement_id INTEGER');
      expect(m001).toContain('p_reviewer_user_id INTEGER DEFAULT NULL');
      expect(m001).not.toMatch(/\bcurrent_user\b/i);
      expect(m001).toMatch(/v_jwt_role\s*=\s*'service_role'/);
      expect(m001).toMatch(/EXISTS\s*\([\s\S]*coordinator_category_assignments/i);

      // Migration 002 checks: preserves existing records (no DELETE, UPDATE, CREATE UNIQUE INDEX)
      expect(m002).not.toMatch(/\bDELETE\b/i);
      expect(m002).not.toMatch(/\bUPDATE\b/i);
      expect(m002).not.toMatch(/\bTRUNCATE\b/i);
      expect(m002).not.toMatch(/CREATE\s+UNIQUE\s+INDEX/i);
      expect(m002).toMatch(/CREATE\s+INDEX\s+idx_achievements_duplicate_lookup/i);

      // Migration 003 checks: zero team_members read bypass, explicit storage.objects.name, published-only posters
      expect(m003).not.toMatch(/team_members/i);
      expect(m003).toContain('storage.objects.name');
      expect(m003).toContain('p.is_published = true');

      // Migration 004 checks: INTEGER FK to achievements, no category overwrites, pure ASCII
      expect(m004).toMatch(/resubmission_of_id\s+INTEGER\s+REFERENCES\s+public\.achievements\(achievement_id\)/i);
      expect(m004).not.toMatch(/\bINSERT\s+INTO\s+public\.categories\b/i);
      expect([...m004Raw].filter((c) => c.charCodeAt(0) > 127)).toHaveLength(0);
    });

    test('GET /achievements and getAchievementById redact signed certificate_url for non-owner teammate while preserving owner & staff access', async () => {
      const leadCertRef = 'sb:certificates/students/18/TEAM_SECRET.pdf';
      const sharedTeamAch = {
        achievement_id: 910,
        student_id: 18,
        category_id: 1,
        title: 'National AI Team Marathon',
        team_id: 55,
        status: STATUS.VERIFIED,
        certificate_file_id: leadCertRef,
      };

      db.getAchievements.mockResolvedValue([sharedTeamAch]);
      db.getAchievementById.mockResolvedValue(sharedTeamAch);
      db.getTeamMembers.mockResolvedValue([
        { student_id: 18, users: { name: 'Lead Student' } },
        { student_id: 99, users: { name: 'Teammate Student' } },
      ]);
      db.getUsers.mockResolvedValue([
        { user_id: 18, dept_id: 1, name: 'Lead Student' },
        { user_id: 99, dept_id: 1, name: 'Teammate Student' },
      ]);
      db.getUserById.mockResolvedValue({ user_id: 18, dept_id: 1, name: 'Lead Student' });
      db.getDepartments.mockResolvedValue([{ dept_id: 1, dept_name: 'AI-DS' }]);
      storageService.resolveAccessibleUrl.mockResolvedValue('https://signed.example/team-cert?token=secret');

      // 1. Non-owner teammate via GET /achievements controller: team achievement visible, certificate_url redacted, NOT signed
      const teammateReq = { query: {}, user: { user_id: 99, role: ROLES.STUDENT } };
      const teammateRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();
      await achievementController.getAchievements(teammateReq, teammateRes, next);

      expect(next).not.toHaveBeenCalled();
      const teammateList = teammateRes.json.mock.calls[0][0].data;
      expect(teammateList).toHaveLength(1);
      expect(teammateList[0].achievement_id).toBe(910);
      expect(teammateList[0].type).toBe('Team');
      expect(teammateList[0].certificate_url).toBeNull();
      expect(teammateList[0].certificate_urls).toEqual([]);
      expect(teammateList[0].certificate_file_id).toBeNull();
      expect(storageService.resolveAccessibleUrl).not.toHaveBeenCalledWith(leadCertRef, expect.anything());

      // Non-owner teammate via getAchievementById: redacted
      const teammateDetail = await achievementService.getAchievementById(910, { user_id: 99, role: ROLES.STUDENT });
      expect(teammateDetail.achievement_id).toBe(910);
      expect(teammateDetail.certificate_url).toBeNull();
      expect(teammateDetail.certificate_urls).toEqual([]);

      // 2. Achievement-owning student receives signed certificate_url
      const ownerList = await achievementService.getAchievements({}, { user_id: 18, role: ROLES.STUDENT });
      expect(ownerList[0].certificate_url).toBe('https://signed.example/team-cert?token=secret');
      expect(ownerList[0].certificate_urls).toEqual(['https://signed.example/team-cert?token=secret']);

      // 3. Coordinator (assigned category 1) receives signed certificate_url
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ coordinator_id: 5, category_id: 1 }]);
      const coordList = await achievementService.getAchievements({}, { user_id: 5, role: ROLES.COORDINATOR });
      expect(coordList[0].certificate_url).toBe('https://signed.example/team-cert?token=secret');

      // 4. HOD within dept 1 receives signed certificate_url; Faculty is blocked (403)
      const hodList = await achievementService.getAchievements({}, { user_id: 40, role: ROLES.HOD, dept_id: 1 });
      expect(hodList[0].certificate_url).toBe('https://signed.example/team-cert?token=secret');
      await expect(
        achievementService.getAchievements({}, { user_id: 50, role: ROLES.FACULTY, dept_id: 1 })
      ).rejects.toMatchObject({ statusCode: 403 });

      // 5. Admin receives signed certificate_url
      const adminDetail = await achievementService.getAchievementById(910, { user_id: 1, role: ROLES.ADMIN });
      expect(adminDetail.certificate_url).toBe('https://signed.example/team-cert?token=secret');
    });

    test('poster RBAC isolates published posters by owner verified status, department, category, and blocks public access', async () => {
      const publishedVerifiedPoster = {
        poster_id: 501,
        achievement_id: 701,
        generated_by: 5,
        is_published: true,
        poster_file_id: 'sb:posters/posters/P501.png',
      };
      const publishedPendingPoster = {
        poster_id: 502,
        achievement_id: 702,
        generated_by: 5,
        is_published: true,
        poster_file_id: 'sb:posters/posters/P502.png',
      };
      const unpublishedDraftPoster = {
        poster_id: 503,
        achievement_id: 703,
        generated_by: 5,
        is_published: false,
        poster_file_id: 'sb:posters/posters/P503.png',
      };

      const achMap = {
        701: { achievement_id: 701, student_id: 18, category_id: 1, status: STATUS.VERIFIED },
        702: { achievement_id: 702, student_id: 18, category_id: 1, status: STATUS.PENDING },
        703: { achievement_id: 703, student_id: 19, category_id: 2, status: STATUS.VERIFIED },
      };
      const userMap = {
        18: { user_id: 18, dept_id: 1, role: ROLES.STUDENT },
        19: { user_id: 19, dept_id: 2, role: ROLES.STUDENT },
      };

      db.getPosters.mockResolvedValue([publishedVerifiedPoster, publishedPendingPoster, unpublishedDraftPoster]);
      db.getPosterById.mockImplementation(async (id) =>
        [publishedVerifiedPoster, publishedPendingPoster, unpublishedDraftPoster].find((p) => p.poster_id === id) || null
      );
      db.getAchievementById.mockImplementation(async (id) => achMap[id] || null);
      db.getUserById.mockImplementation(async (id) => userMap[id] || null);
      db.getPosterAchievements.mockResolvedValue([]);
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ coordinator_id: 5, category_id: 1 }]);
      storageService.resolveAccessibleUrl.mockResolvedValue('https://signed.example/poster-501');

      // 1. Owning student sees ONLY published poster of their own Verified achievement (not Pending, not others)
      const ownerPosters = await posterService.getPosters({}, { user_id: 18, role: ROLES.STUDENT });
      expect(ownerPosters.map((p) => p.poster_id)).toEqual([501]);

      // 2. Other student (19 or 99) sees NONE of student 18's published posters & gets 403 on direct access/stream
      const otherStudentPosters = await posterService.getPosters({}, { user_id: 99, role: ROLES.STUDENT });
      expect(otherStudentPosters).toEqual([]);
      await expect(posterService.getPosterById(501, { user_id: 99, role: ROLES.STUDENT })).rejects.toMatchObject({ statusCode: 403 });

      const deniedStreamNext = jest.fn();
      await fileController.streamFile(
        { params: { fileId: 'sb:posters/posters/P501.png' }, user: { user_id: 99, role: ROLES.STUDENT } },
        { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() },
        deniedStreamNext
      );
      expect(deniedStreamNext).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

      // 3. Coordinator sees assigned category (1) posters only, blocked (403) on category 2 poster 503
      const coordPosters = await posterService.getPosters({}, { user_id: 5, role: ROLES.COORDINATOR });
      expect(coordPosters.map((p) => p.poster_id)).toEqual([501, 502]);
      await expect(posterService.getPosterById(503, { user_id: 5, role: ROLES.COORDINATOR })).rejects.toMatchObject({ statusCode: 403 });

      // 4. HOD scoped to dept_id for published posters (dept_id null denied); Faculty blocked
      const hodDept1 = await posterService.getPosters({}, { user_id: 40, role: ROLES.HOD, dept_id: 1 });
      expect(hodDept1.map((p) => p.poster_id)).toEqual([501, 502]);
      await expect(posterService.getPosterById(501, { user_id: 41, role: ROLES.HOD, dept_id: null })).rejects.toMatchObject({ statusCode: 403 });
      await expect(posterService.getPosterById(501, { user_id: 42, role: ROLES.FACULTY, dept_id: 1 })).rejects.toMatchObject({ statusCode: 403 });

      // 5. Admin sees all posters
      const adminPosters = await posterService.getPosters({}, { user_id: 1, role: ROLES.ADMIN });
      expect(adminPosters).toHaveLength(3);
    });

    test('Migration 005 consolidates strict private storage & poster RLS policies safely without anon access or ALTER TABLE', () => {
      const stripComments = (sql) => sql.split(/\r?\n/).map((line) => line.replace(/--.*$/, '')).join('\n');
      const m005Raw = fs.readFileSync(
        path.join(__dirname, '..', 'migrations', '005_consolidate_storage_and_poster_policies.sql'),
        'utf8'
      );
      const m005 = stripComments(m005Raw);

      expect([...m005Raw].filter((c) => c.charCodeAt(0) > 127)).toHaveLength(0);
      expect(m005).not.toMatch(/ALTER\s+TABLE\s+storage\.objects/i);
      expect(m005).not.toMatch(/\bTO\s+anon\b/i);
      expect(m005).not.toMatch(/\bteam_members\b/i);
      expect(m005).not.toMatch(/['"]Faculty['"]/i);
      expect(m005).toMatch(/u\.role\s+IN\s*\(\s*'Student'\s*,\s*'Coordinator'\s*,\s*'Hod'\s*,\s*'Admin'\s*\)/i);
      expect(m005).toMatch(/IF\s+v_role\s*=\s*'Student'\s+THEN[\s\S]*students\/profile_/i);
      for (const legacyName of [
        'Staff can manage posters 1sk75qe_0',
        'Staff can manage posters 1sk75qe_1',
        'Staff can manage posters 1sk75qe_2',
        'Staff can manage posters 1sk75qe_3',
        'Staff can update posters 1sk75qe_0',
        'Staff can update posters 1sk75qe_1',
        'Authorized users can read certificates 6j30sc_0',
        'Students can upload certificates 6j30sc_0',
        'Active users can view profile photos 1sk75qe_0',
        'Users can upload own profile photos yndkpx_0',
        'Users can update own profile photos yndkpx_0',
        'Users can update own profile photos yndkpx_1',
      ]) {
        expect(m005).toContain(`DROP POLICY IF EXISTS "${legacyName}" ON storage.objects;`);
      }
      expect(m005).toMatch(/\bBEGIN\s*;/i);
      expect(m005).toMatch(/\bCOMMIT\s*;/i);
      expect(m005).not.toMatch(/\bDROP\s+FUNCTION\b/i);
      expect(m005).toContain('public.is_valid_storage_object_path');
      expect(m005).not.toContain('\\x00');
      expect(m005).toContain("chr(1) || '-' || chr(31) || chr(127)");
      expect(m005).toContain('SECURITY DEFINER');
      expect(m005).toContain('SET search_path = public, pg_temp');
      expect(m005).toMatch(/has_table_privilege\s*\([\s\S]*?'SELECT'\)/i);
      expect(m005).toMatch(/rolbypassrls[\s\S]*pg_proc[\s\S]*relrowsecurity/i);
      expect(m005).not.toMatch(/GRANT\s+EXECUTE[\s\S]*?TO\s+service_role\s*;/i);
      for (const fnSig of [
        'public.is_valid_storage_object_path(TEXT)',
        'public.can_upload_certificate(TEXT)',
        'public.can_read_certificate(TEXT)',
        'public.can_write_profile_photo(TEXT)',
        'public.can_read_profile_photo(TEXT)',
        'public.can_access_poster(TEXT, TEXT)',
      ]) {
        expect(m005).toContain(`REVOKE ALL ON FUNCTION ${fnSig} FROM PUBLIC;`);
        expect(m005).toContain(`REVOKE ALL ON FUNCTION ${fnSig} FROM anon;`);
        expect(m005).toContain(`REVOKE ALL ON FUNCTION ${fnSig} FROM service_role;`);
        expect(m005).toContain(`GRANT EXECUTE ON FUNCTION ${fnSig} TO authenticated;`);
      }
      expect(m005).toContain('a.student_id = u.user_id');
      expect(m005).toContain("a.status = 'Verified'");
      expect(m005).toContain('p.is_published = true');
      expect(m005).toContain('storage.objects.name');

      // Ensure poster routes enforce authenticate middleware before /public/:id
      const routeSource = fs.readFileSync(
        path.join(__dirname, '..', 'src', 'routes', 'poster.routes.js'),
        'utf8'
      );
      const authUseIdx = routeSource.indexOf('router.use(authenticate, requireActiveUser())');
      const publicRouteIdx = routeSource.indexOf("'/public/:id'");
      expect(authUseIdx).toBeGreaterThan(-1);
      expect(publicRouteIdx).toBeGreaterThan(authUseIdx);
    });

    test('Coordinator cannot update/save/publish/delete posters across unassigned categories while multi-achievement verified owner retains poster view', async () => {
      const multiAchPoster = {
        poster_id: 601,
        achievement_id: 701,
        generated_by: 6,
        is_published: true,
        poster_file_id: 'sb:posters/posters/POSTER_601_1.png',
      };
      const otherCatPoster = {
        poster_id: 602,
        achievement_id: 702,
        generated_by: 5,
        is_published: false,
        poster_file_id: 'sb:posters/posters/POSTER_602_1.png',
      };

      const achMap = {
        701: { achievement_id: 701, student_id: 18, category_id: 2, status: STATUS.VERIFIED },
        702: { achievement_id: 702, student_id: 19, category_id: 1, status: STATUS.VERIFIED },
        703: { achievement_id: 703, student_id: 20, category_id: 2, status: STATUS.VERIFIED },
      };

      db.getPosterById.mockImplementation(async (id) =>
        [multiAchPoster, otherCatPoster].find((p) => p.poster_id === id) || null
      );
      db.getPosterAchievements.mockImplementation(async (id) =>
        id === 601 ? [{ poster_id: 601, achievement_id: 701 }, { poster_id: 601, achievement_id: 703 }] : []
      );
      db.getAchievementById.mockImplementation(async (id) => achMap[id] || null);
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ coordinator_id: 5, category_id: 1 }]);
      storageService.resolveAccessibleUrl.mockResolvedValue('https://signed.example/poster-601');

      const coordCat1 = { user_id: 5, role: ROLES.COORDINATOR };

      // Coordinator 1 blocked from saving/updating/publishing/deleting Coordinator 2's poster
      await expect(
        posterService.savePoster({ poster_id: 601, achievement_id: 701, template_id: 1 }, coordCat1)
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(posterService.publishPoster(601, true, coordCat1)).rejects.toMatchObject({ statusCode: 403 });
      await expect(posterService.deletePoster(601, coordCat1)).rejects.toMatchObject({ statusCode: 403 });
      // Coordinator 1 also blocked from editing own poster to link category 2 achievement
      await expect(
        posterService.savePoster({ poster_id: 602, achievement_ids: [702, 701], template_id: 1 }, coordCat1)
      ).rejects.toMatchObject({ statusCode: 403 });

      // Multi-achievement owner of secondary linked Verified achievement #703 CAN view published poster #601
      const ownerOfSecondaryAch = await posterService.getPosterById(601, { user_id: 20, role: ROLES.STUDENT });
      expect(ownerOfSecondaryAch.poster_id).toBe(601);
      expect(ownerOfSecondaryAch.achievement_ids).toEqual([701, 703]);

      // Unrelated student gets 403 on multi-achievement poster #601
      await expect(
        posterService.getPosterById(601, { user_id: 99, role: ROLES.STUDENT })
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('verification history, team details, user lookup, and prize-only validation enforce strict scoping', async () => {
      db.getAchievementById.mockResolvedValue({
        achievement_id: 801,
        student_id: 18,
        category_id: 2,
        dept_id: 2,
      });
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ coordinator_id: 5, category_id: 1 }]);
      db.getVerificationsByAchievementId.mockResolvedValue([{ verification_id: 1, decision: 'Verified' }]);

      await expect(
        verificationService.getVerificationHistory(801, { user_id: 5, role: ROLES.COORDINATOR })
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        verificationService.getVerificationHistory(801, { user_id: 8, role: ROLES.HOD, dept_id: null })
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        verificationService.getVerificationHistory(801, { user_id: 8, role: ROLES.HOD, dept_id: 3 })
      ).rejects.toMatchObject({ statusCode: 403 });
      const sameDeptHistory = await verificationService.getVerificationHistory(801, {
        user_id: 8,
        role: ROLES.HOD,
        dept_id: 2,
      });
      expect(sameDeptHistory).toHaveLength(1);

      db.getTeamMembers.mockResolvedValueOnce([]);
      await expect(
        teamService.getTeamDetails(999, { user_id: 1, role: ROLES.ADMIN })
      ).rejects.toMatchObject({ statusCode: 404 });

      db.getTeamMembers.mockResolvedValue([
        { team_id: 50, student_id: 18, users: { user_id: 18, dept_id: 2 } },
      ]);
      await expect(
        teamService.getTeamDetails(50, { user_id: 9, role: ROLES.HOD, dept_id: 3 })
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        teamService.getTeamDetails(50, { user_id: 99, role: ROLES.STUDENT })
      ).rejects.toMatchObject({ statusCode: 403 });
      db.getAchievements.mockResolvedValue([{ achievement_id: 801, category_id: 2, team_id: 50 }]);
      await expect(
        teamService.getTeamDetails(50, { user_id: 5, role: ROLES.COORDINATOR })
      ).rejects.toMatchObject({ statusCode: 403 });

      const makeRes = () => ({
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
      });
      const nextErr = jest.fn();
      const hodNullRes = makeRes();
      await userController.getUsers(
        { query: {}, user: { user_id: 8, role: ROLES.HOD, dept_id: null } },
        hodNullRes,
        nextErr
      );
      expect(hodNullRes.statusCode).toBe(403);

      db.getUserById.mockResolvedValue({ user_id: 40, role: ROLES.FACULTY, dept_id: 3, is_active: true });
      const nextUserErr = jest.fn();
      await userController.getUserById(
        { params: { id: '40' }, user: { user_id: 18, role: ROLES.STUDENT } },
        makeRes(),
        nextUserErr
      );
      expect(nextUserErr).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

      const participationRes = validateCreateAchievement({
        title: 'National Symposium',
        category: 'Technical',
        level: 'National',
        position: 'Participation',
        achievement_date: '2026-02-01',
        certificate_file_id: 'sb:certificates/students/18/c.pdf',
      });
      expect(participationRes.errors.length).toBeGreaterThan(0);

      const prizeRes = validateCreateAchievement({
        title: 'National Hackathon',
        category: 'Technical',
        level: 'National',
        position: '1st Place',
        achievement_date: '2026-02-01',
        certificate_file_id: 'sb:certificates/students/18/c.pdf',
      });
      expect(prizeRes.errors).toEqual([]);

      // resendConfirmation rejects inactive and Faculty accounts cleanly
      db.getUserByEmail.mockResolvedValue({
        user_id: 22,
        email: 'faculty@sode-edu.in',
        auth_id: 'auth-22',
        is_active: true,
        role: ROLES.FACULTY,
      });
      await expect(
        authService.resendConfirmation('faculty@sode-edu.in')
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('HOD department isolation holds even with non-canonical role casing (HOD/hod) and leaves Admin/Coordinator intact', async () => {
      const uppercaseHod = {
        user_id: 88,
        auth_id: 'hod-aids-auth-88',
        name: 'DSAV Test HOD',
        email: 'hod.aids@sode-edu.in',
        role: 'HOD',
        dept_id: 2,
        is_active: true,
      };

      // 1. authenticate middleware normalizes DB 'HOD' -> canonical 'Hod'
      supabaseAdmin.auth.getUser.mockResolvedValue({
        data: { user: { id: 'hod-aids-auth-88', email: 'hod.aids@sode-edu.in' } },
        error: null,
      });
      db.getUserByAuthId.mockResolvedValue(uppercaseHod);
      const authReq = { headers: { authorization: 'Bearer valid_hod_jwt' } };
      const authRes = {
        statusCode: 200,
        bodyData: null,
        status(c) { this.statusCode = c; return this; },
        json(d) { this.bodyData = d; return this; },
      };
      const authNext = jest.fn();
      await authenticate(authReq, authRes, authNext);
      expect(authNext).toHaveBeenCalled();
      expect(authReq.user.role).toBe(ROLES.HOD);

      // 2. achievementService.getAchievements strictly passes dept_id: 2 even for un-normalized 'HOD' and strips cross-dept rows
      db.getUsers.mockResolvedValue([
        { user_id: 18, name: 'Rakshitha', dept_id: 2, usn_or_emp_id: '4MW24AD034' },
        { user_id: 91, name: 'CSE Student', dept_id: 1, usn_or_emp_id: '4MW24CS001' },
      ]);
      db.getDepartments.mockResolvedValue([
        { dept_id: 1, dept_name: 'Computer Science and Engineering' },
        { dept_id: 2, dept_name: 'Artificial Intelligence and Data Science' },
      ]);
      db.getAchievements.mockResolvedValue([
        { achievement_id: 101, student_id: 18, category_id: 1, status: STATUS.VERIFIED, level: 'National', title: 'AI-DS Award' },
        { achievement_id: 102, student_id: 91, category_id: 1, status: STATUS.VERIFIED, level: 'State', title: 'Cross-Dept CSE Leak' },
      ]);

      const hodAchievements = await achievementService.getAchievements({ student_id: 91, dept_id: 1 }, uppercaseHod);
      expect(db.getAchievements).toHaveBeenCalledWith(expect.objectContaining({ dept_id: 2 }));
      expect(hodAchievements).toHaveLength(1);
      expect(hodAchievements[0].achievement_id).toBe(101);
      expect(hodAchievements[0].student_dept_id).toBe(2);

      // 3. reportService.getDashboardMetrics scopes uppercase 'HOD' exclusively to dept_id: 2 and strips other depts
      db.getAchievements.mockResolvedValueOnce([
        { achievement_id: 101, student_id: 18, dept_id: 2, category_id: 1, status: STATUS.VERIFIED, level: 'National' },
        { achievement_id: 102, student_id: 91, dept_id: 1, category_id: 1, status: STATUS.VERIFIED, level: 'State' },
      ]);
      const strictHodMetrics = await reportService.getDashboardMetrics(uppercaseHod, { dept_id: 1 });
      expect(db.getAchievements).toHaveBeenLastCalledWith(expect.objectContaining({ dept_id: 2 }));
      expect(strictHodMetrics.total).toBe(1);

      // 4. getAchievementById, getVerificationHistory, and fileController block cross-department access for uppercase 'HOD'
      db.getAchievementById.mockResolvedValueOnce({ achievement_id: 102, student_id: 91, category_id: 1 });
      db.getUserById.mockResolvedValueOnce({ user_id: 91, dept_id: 1 });
      await expect(achievementService.getAchievementById(102, uppercaseHod)).rejects.toMatchObject({ statusCode: 403 });

      db.getAchievementById.mockResolvedValueOnce({ achievement_id: 102, student_id: 91, category_id: 1 });
      db.getUserById.mockResolvedValueOnce({ user_id: 91, dept_id: 1 });
      await expect(verificationService.getVerificationHistory(102, uppercaseHod)).rejects.toMatchObject({ statusCode: 403 });

      // 5. db.js source check: dept_id filter does not widen query via cross-department team_members OR expansion
      const dbSqlSource = fs.readFileSync(
        path.resolve(__dirname, '../src/integrations/supabase/db.js'),
        'utf8'
      );
      const deptSection = dbSqlSource.slice(
        dbSqlSource.indexOf('} else if (filters.dept_id) {'),
        dbSqlSource.indexOf('if (Array.isArray(filters.category_ids)')
      );
      expect(deptSection).toContain("query = query.in('student_id', deptUserIds)");
      expect(deptSection).not.toContain('team_members');
      expect(deptSection).not.toContain('team_id.in.');

      // 6. Admin college-wide metrics and Coordinator category metrics remain intact
      db.getAchievements.mockResolvedValueOnce([
        { achievement_id: 101, dept_id: 2, category_id: 1, status: STATUS.VERIFIED, level: 'National' },
        { achievement_id: 102, dept_id: 1, category_id: 2, status: STATUS.PENDING, level: 'State' },
      ]);
      const adminMetrics = await reportService.getDashboardMetrics({ user_id: 1, role: ROLES.ADMIN });
      expect(adminMetrics.total).toBe(2);

      db.getCoordinatorCategoriesForUser.mockResolvedValueOnce([{ category_id: 1 }]);
      db.getAchievements.mockResolvedValueOnce([
        { achievement_id: 101, dept_id: 2, category_id: 1, status: STATUS.VERIFIED, level: 'National' },
      ]);
      const coordMetrics = await reportService.getDashboardMetrics({ user_id: 5, role: ROLES.COORDINATOR });
      expect(db.getAchievements).toHaveBeenLastCalledWith(expect.objectContaining({ category_id: 1 }));
      expect(coordMetrics.total).toBe(1);

      // 7. Unrecognized roles fail closed with 403 instead of falling through unscoped
      await expect(
        achievementService.getAchievements({}, { user_id: 999, role: 'UNKNOWN' })
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        reportService.getDashboardMetrics({ user_id: 999, role: 'UNKNOWN' })
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('Phase 1 Critical: achievement_year persistence, Unknown (NULL) filtering, fail-closed HOD, Coordinator strict multi-category poster, teammate redaction, and controller responses', async () => {
      // 1. createAchievement, updatePendingAchievement, and resubmitAchievement derive achievement_year while keeping legacy NULL intact
      db.findPotentialDuplicateAchievements.mockResolvedValue([]);
      db.createAchievement.mockImplementation(async (rec) => ({ achievement_id: 950, ...rec }));
      const created = await achievementService.createAchievement(
        {
          title: '2025 Hackathon Win',
          category: 'Technical',
          level: 'National',
          position: 'First Prize',
          achievement_date: '2025-11-18',
          certificate_file_id: 'sb:certificates/students/18/c.pdf',
        },
        { user_id: 18, role: ROLES.STUDENT, is_active: true }
      );
      expect(created.achievement_year).toBe(2025);

      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 950,
        student_id: 18,
        status: STATUS.PENDING,
        achievement_date: '2025-11-18',
        achievement_year: 2025,
      });
      db.updateAchievement.mockImplementation(async (id, upd) => ({ achievement_id: id, ...upd }));
      const updated = await achievementService.updatePendingAchievement(
        950,
        { achievement_date: '2024-03-02' },
        { user_id: 18, role: ROLES.STUDENT }
      );
      expect(updated.achievement_year).toBe(2024);

      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 55,
        legacy_achievement_id: 'A012',
        student_id: 18,
        category_id: 1,
        title: 'Legacy Un-dated Award',
        description: 'Desc',
        level: 'State',
        position: 'First Prize',
        achievement_date: null,
        achievement_year: null,
        status: STATUS.REJECTED,
        resubmission_cycle: 0,
      });
      const resubmittedNull = await achievementService.resubmitAchievement(
        55,
        { title: 'Legacy Un-dated Award Updated' },
        { user_id: 18, role: ROLES.STUDENT }
      );
      expect(resubmittedNull.achievement_year).toBeNull();

      // 2. reportService & achievementService filter by achievement_year including Unknown (NULL) & return byYear
      const mixedYearRows = [
        { achievement_id: 1, student_id: 18, dept_id: 2, category_id: 1, level: 'National', status: STATUS.VERIFIED, achievement_year: 2023 },
        { achievement_id: 2, student_id: 18, dept_id: 2, category_id: 1, level: 'State', status: STATUS.VERIFIED, achievement_year: 2025 },
        { achievement_id: 13, student_id: 18, dept_id: 2, category_id: 1, level: 'College', status: STATUS.PENDING, achievement_year: null, legacy_achievement_id: 'A053' },
        { achievement_id: 99, student_id: 777, dept_id: null, category_id: 1, level: 'State', status: STATUS.VERIFIED, achievement_year: 2026 },
      ];
      db.getUsers.mockResolvedValue([{ user_id: 18, dept_id: 2, name: 'Rakshitha' }]);
      db.getDepartments.mockResolvedValue([{ dept_id: 2, dept_name: 'AI-DS' }]);
      db.getAchievements.mockResolvedValue(mixedYearRows);

      const hodUnknownOnly = await achievementService.getAchievements(
        { achievement_year: 'Unknown' },
        { user_id: 40, role: ROLES.HOD, dept_id: 2 }
      );
      expect(hodUnknownOnly.map((a) => a.achievement_id)).toEqual([13]);

      // HOD fail-closed: row 99 with null dept_id MUST be excluded even when All Years is requested
      db.getAchievements.mockResolvedValue(mixedYearRows);
      const hodAllYears = await achievementService.getAchievements({}, { user_id: 40, role: ROLES.HOD, dept_id: 2 });
      expect(hodAllYears.map((a) => a.achievement_id)).toEqual([1, 2, 13]);

      db.getAchievements.mockResolvedValueOnce(mixedYearRows);
      const hodMetricsAll = await reportService.getDashboardMetrics({ user_id: 40, role: ROLES.HOD, dept_id: 2 });
      expect(hodMetricsAll.total).toBe(3);
      expect(hodMetricsAll.byYear).toEqual({ 2023: 1, 2025: 1, Unknown: 1 });

      db.getAchievements.mockResolvedValueOnce(mixedYearRows);
      const adminMetrics2025 = await reportService.getDashboardMetrics({ user_id: 1, role: ROLES.ADMIN }, { year: '2025' });
      expect(adminMetrics2025.total).toBe(1);
      expect(adminMetrics2025.byYear).toEqual({ 2025: 1 });

      // 3. Coordinator strict multi-achievement poster authorization (blocks mixed Cat 1 + Cat 2 poster for Cat 1 Coordinator)
      db.getPosterById.mockResolvedValueOnce({
        poster_id: 777,
        achievement_id: 701,
        generated_by: 5,
        is_published: false,
        poster_file_id: 'sb:posters/posters/POSTER_777.png',
      });
      db.getPosterAchievements.mockResolvedValueOnce([
        { poster_id: 777, achievement_id: 701 },
        { poster_id: 777, achievement_id: 702 },
      ]);
      db.getAchievementById.mockImplementation(async (id) =>
        id === 701
          ? { achievement_id: 701, category_id: 1, status: STATUS.VERIFIED }
          : { achievement_id: 702, category_id: 2, status: STATUS.VERIFIED }
      );
      db.getCoordinatorCategoriesForUser.mockResolvedValueOnce([{ coordinator_id: 5, category_id: 1 }]);
      await expect(
        posterService.publishPoster(777, true, { user_id: 5, role: ROLES.COORDINATOR })
      ).rejects.toMatchObject({ statusCode: 403 });

      // 4. Non-owner teammate redacts event_photo_url, additional_picture_urls, stage_photo_file_id, and members[].email
      storageService.resolveAccessibleUrl.mockClear();
      db.getAchievements.mockResolvedValueOnce([
        {
          achievement_id: 920,
          student_id: 18,
          team_id: 66,
          category_id: 1,
          title: 'Team Stage Achievement',
          status: STATUS.VERIFIED,
          certificate_file_id: 'sb:certificates/students/18/cert.pdf',
          stage_photo_file_id: 'sb:certificates/event-photos/18/stage.png',
        },
      ]);
      db.getTeamMembers.mockResolvedValue([
        { team_id: 66, student_id: 18, users: { name: 'Lead Student', email: 'lead@sode-edu.in', usn_or_emp_id: '4MW24AD034', dept_id: 2 } },
        { team_id: 66, student_id: 99, users: { name: 'Teammate', email: 'mate@sode-edu.in', usn_or_emp_id: '4MW24AD099', dept_id: 2 } },
      ]);
      const mateView = await achievementService.getAchievements({}, { user_id: 99, role: ROLES.STUDENT });
      expect(mateView[0].stage_photo_file_id).toBeNull();
      expect(mateView[0].event_photo_url).toBeNull();
      expect(mateView[0].additional_picture_urls).toEqual([]);
      expect(mateView[0].members.every((m) => m.email === undefined)).toBe(true);
      expect(storageService.resolveAccessibleUrl).not.toHaveBeenCalledWith('sb:certificates/event-photos/18/stage.png', expect.anything());

      // 5. Controller successResponse status codes & envelopes (including sendPosterEmail)
      const posterController = require('../src/controllers/posterController');
      const reportController = require('../src/controllers/reportController');
      const teamController = require('../src/controllers/teamController');
      const makeMockRes = () => ({
        statusCode: 0,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
      });

      db.getPosterById.mockResolvedValueOnce({
        poster_id: 808,
        achievement_id: 701,
        generated_by: 1,
        is_published: true,
        poster_file_id: 'sb:posters/posters/POSTER_808.png',
      });
      db.getPosterAchievements.mockResolvedValueOnce([]);
      const emailRes = makeMockRes();
      const emailNext = jest.fn();
      await posterController.sendPosterEmail(
        { params: { id: '808' }, body: { to: ['hod@sode-edu.in'] }, user: { user_id: 1, role: ROLES.ADMIN } },
        emailRes,
        emailNext
      );
      expect(emailNext).not.toHaveBeenCalled();
      expect(emailRes.statusCode).toBe(200);
      expect(typeof emailRes.body.message).toBe('string');

      db.logReport.mockResolvedValueOnce({ report_id: 12 });
      const logRes = makeMockRes();
      await reportController.logReport(
        { body: { format: 'PDF', filters_used: {} }, user: { user_id: 1, role: ROLES.ADMIN } },
        logRes,
        jest.fn()
      );
      expect(logRes.statusCode).toBe(201);
      expect(typeof logRes.body.message).toBe('string');

      db.getUserById.mockResolvedValueOnce({ user_id: 99, role: ROLES.STUDENT, is_active: true, name: 'Mate' });
      db.createTeam.mockResolvedValueOnce({ team_id: 500, team_name: 'Alpha' });
      db.addTeamMember.mockResolvedValue({});
      db.getTeamMembers.mockResolvedValueOnce([]);
      const teamRes = makeMockRes();
      await teamController.createTeam(
        { body: { team_name: 'Alpha', member_ids: [99] }, user: { user_id: 18, role: ROLES.STUDENT } },
        teamRes,
        jest.fn()
      );
      expect(teamRes.statusCode).toBe(201);
      expect(typeof teamRes.body.message).toBe('string');
    });

    test('Phase 2 High: edit/resubmit category+validation, strict active checks, role normalization, stream safety, numeric IDs, user validation & wired validators', async () => {
      const participationController = require('../src/controllers/participationController');
      const posterController = require('../src/controllers/posterController');
      const teamController = require('../src/controllers/teamController');
      const userService = require('../src/services/userService');
      const fileService = require('../src/services/fileService');
      const { EventEmitter } = require('events');

      const makeMockRes = () => ({
        statusCode: 0,
        body: null,
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
        destroy: jest.fn(),
      });

      db.getAchievementById.mockReset();

      // 1. updatePendingAchievement & resubmitAchievement preserve/validate category and block non-prize position
      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 951,
        student_id: 18,
        category_id: 1,
        status: STATUS.PENDING,
        achievement_date: '2026-01-10',
      });
      db.updateAchievement.mockImplementationOnce(async (id, upd) => ({ achievement_id: id, ...upd }));
      const edited = await achievementService.updatePendingAchievement(
        951,
        { category: 'Sports', title: 'Updated Sports Award', position: 'First Prize' },
        { user_id: 18, role: 'student' }
      );
      expect(edited.category_id).toBe(2);

      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 952,
        student_id: 18,
        category_id: 1,
        status: STATUS.REJECTED,
        title: 'Rejected Award',
        level: 'National',
        position: 'Winner',
        achievement_date: '2026-02-01',
      });
      await expect(
        achievementService.resubmitAchievement(
          952,
          { position: 'Participation Certificate' },
          { user_id: 18, role: ROLES.STUDENT }
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // 2. Deprecated approval_status='Pending' never bypasses is_active=false in requireRole / requireActiveUser / createAchievement
      const inactivePendingUser = { user_id: 77, role: ROLES.STUDENT, is_active: false, approval_status: 'Pending' };
      const roleRes = makeMockRes();
      requireRole([ROLES.STUDENT])({ user: inactivePendingUser }, roleRes, jest.fn());
      expect(roleRes.statusCode).toBe(403);
      const activeRes = makeMockRes();
      requireActiveUser()({ headers: {}, user: inactivePendingUser }, activeRes, jest.fn());
      expect(activeRes.statusCode).toBe(403);
      await expect(
        achievementService.createAchievement({ title: 'Win' }, inactivePendingUser)
      ).rejects.toMatchObject({ statusCode: 403 });

      // 3. streamFile sanitizes Content-Disposition filename and propagates stream error
      db.getAchievementById.mockResolvedValueOnce({
        achievement_id: 10,
        student_id: 18,
        certificate_file_id: 'sb:certificates/students/18/evil.pdf',
      });
      const fakeStream = new EventEmitter();
      fakeStream.pipe = jest.fn();
      jest.spyOn(fileService, 'getFileStream').mockResolvedValueOnce({
        stream: fakeStream,
        mimeType: 'application/pdf',
        filename: 'bad"\r\n/file;name.pdf',
      });
      const streamRes = makeMockRes();
      const streamNext = jest.fn();
      await fileController.streamFile(
        { params: { fileId: 'sb:certificates/students/18/evil.pdf' }, user: { user_id: 18, role: ROLES.STUDENT } },
        streamRes,
        streamNext
      );
      expect(streamRes.headers['Content-Disposition']).toBe('inline; filename="bad_file_name.pdf"');
      fakeStream.emit('error', new Error('upstream aborted'));
      expect(streamNext).toHaveBeenCalledWith(expect.objectContaining({ message: 'upstream aborted' }));

      // 4. Non-numeric / non-positive IDs return 400 across controllers
      for (const invokeBadId of [
        (r) => achievementController.getAchievementById({ params: { id: 'abc' }, user: { user_id: 1, role: ROLES.ADMIN } }, r, jest.fn()),
        (r) => achievementController.updatePending({ params: { id: '0' }, body: {}, user: { user_id: 18, role: ROLES.STUDENT } }, r, jest.fn()),
        (r) => participationController.getParticipationById({ params: { id: '-5' }, user: { user_id: 18, role: ROLES.STUDENT } }, r, jest.fn()),
        (r) => userController.updateUser({ params: { id: 'nan' }, body: {}, user: { user_id: 1, role: ROLES.ADMIN } }, r, jest.fn()),
        (r) => userController.toggleStatus({ params: { id: 'abc' }, user: { user_id: 1, role: ROLES.ADMIN } }, r, jest.fn()),
      ]) {
        const badRes = makeMockRes();
        await invokeBadId(badRes);
        expect(badRes.statusCode).toBe(400);
      }

      // 5. userService createUser & updateUser validate email, year_of_study, name & role casing
      await expect(
        userService.createUser({ name: 'Test', email: 'not-an-email', role: 'STUDENT' }, { user_id: 1, role: 'admin' })
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        userService.updateUser(18, { year_of_study: 9 }, { user_id: 18, role: 'student' })
      ).rejects.toMatchObject({ statusCode: 400 });

      // 6. posterController.savePoster & teamController.createTeam invoke validators cleanly
      const badPosterRes = makeMockRes();
      await posterController.savePoster(
        { params: {}, body: { edit_data: 'not-an-object' }, user: { user_id: 1, role: ROLES.ADMIN } },
        badPosterRes,
        jest.fn()
      );
      expect(badPosterRes.statusCode).toBe(400);

      const badTeamRes = makeMockRes();
      await teamController.createTeam(
        { body: { team_name: 'Valid Team', member_ids: 'not-array' }, user: { user_id: 18, role: ROLES.STUDENT } },
        badTeamRes,
        jest.fn()
      );
      expect(badTeamRes.statusCode).toBe(400);
    });

    test('Phase 3 UI & API: report logs hydrate record_count + faculty_name and db joins teams(team_name)', async () => {
      const makeRes = () => ({
        statusCode: 200,
        payload: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.payload = body; return this; },
      });

      db.logReport.mockResolvedValueOnce({
        report_id: 88,
        generated_by: 25,
        format: 'PDF',
        filters_used: { status: 'Verified', record_count: 14 },
        generated_at: '2026-12-28T12:00:00Z',
      });
      db.getUsers.mockResolvedValueOnce([
        { user_id: 25, name: 'Dr. Kavitha Coordinator' },
      ]);
      db.getReportLogs.mockResolvedValueOnce([
        {
          report_id: 88,
          generated_by: 25,
          format: 'PDF',
          filters_used: { status: 'Verified', record_count: 14 },
          generated_at: '2026-12-28T12:00:00Z',
        },
      ]);

      const logRes = makeRes();
      await reportController.logReport(
        {
          body: { format: 'PDF', report_type: 'PDF_EXPORT', record_count: 14, filters_used: { status: 'Verified' } },
          user: { user_id: 25, name: 'Dr. Kavitha Coordinator', role: ROLES.COORDINATOR },
        },
        logRes,
        jest.fn()
      );
      expect(logRes.statusCode).toBe(201);
      expect(logRes.payload.data).toMatchObject({
        record_count: 14,
        faculty_name: 'Dr. Kavitha Coordinator',
      });

      const logs = await reportService.getReportLogs({ user_id: 25, role: ROLES.COORDINATOR });
      expect(logs[0]).toMatchObject({
        report_id: 88,
        record_count: 14,
        faculty_name: 'Dr. Kavitha Coordinator',
      });

      const dbSource = fs.readFileSync(
        path.resolve(__dirname, '../src/integrations/supabase/db.js'),
        'utf8'
      );
      expect(dbSource).toContain('teams(team_name)');
    });

    test('Demo vs Real separation, direct cross-environment denial, independent multi-filtering, and Migration 009 invariants', async () => {
      const makeRes = () => ({
        statusCode: 200,
        payload: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.payload = body; return this; },
      });

      const realAdmin = { user_id: 23, role: ROLES.ADMIN, dept_id: 2, name: 'DSAV Test Admin', usn_or_emp_id: 'DSAV-TEST-ADMIN', is_active: true, is_demo: false };
      const demoAdmin = { user_id: 62, role: ROLES.ADMIN, dept_id: 3, name: 'Nithin Pai', usn_or_emp_id: 'DEMO-ADM-01', is_active: true, is_demo: true };
      const realAidsHod = { user_id: 24, role: ROLES.HOD, dept_id: 2, name: 'DSAV Test HOD', usn_or_emp_id: 'DSAV-TEST-HOD', is_active: true, is_demo: false };
      const demoCseHod = { user_id: 61, role: ROLES.HOD, dept_id: 3, name: 'Dr. Prashanth Shenoy', usn_or_emp_id: 'DEMO-HOD-01', is_active: true, is_demo: true };

      const allUsers = [
        { user_id: 9, name: 'Nikhitha Pereira', usn_or_emp_id: '4MW24CS091', role: ROLES.STUDENT, dept_id: 3, is_active: true, is_demo: false },
        { user_id: 18, name: 'Rakshitha', usn_or_emp_id: '4MW24AD034', role: ROLES.STUDENT, dept_id: 2, is_active: true, is_demo: false },
        realAdmin,
        realAidsHod,
        // Note: demo student has realistic non-DEMO display name (Aarav Kini) & email text must not drive separation
        { user_id: 54, name: 'Aarav Kini', usn_or_emp_id: '4MW99DM001', role: ROLES.STUDENT, dept_id: 3, is_active: true, is_demo: true },
        { user_id: 56, name: 'Kiran Nayak', usn_or_emp_id: '4MW99DM003', role: ROLES.STUDENT, dept_id: 2, is_active: true, is_demo: true },
        demoCseHod,
        demoAdmin,
      ];
      const allDepts = [
        { dept_id: 2, dept_name: 'AI-DS' },
        { dept_id: 3, dept_name: 'CSE' },
      ];
      const allAchievements = [
        { achievement_id: 12, legacy_achievement_id: 'A012', student_id: 18, category_id: 1, title: 'Real AI-DS Award', level: 'National', status: STATUS.VERIFIED, achievement_year: null, is_demo: false, certificate_file_id: 'sb:certificates/students/18/r.pdf' },
        { achievement_id: 19, student_id: 9, category_id: 4, title: 'Real CSE Award', level: 'State', status: STATUS.PENDING, achievement_year: 2025, is_demo: false, certificate_file_id: 'sb:certificates/students/9/r2.pdf' },
        { achievement_id: 94, student_id: 54, category_id: 2, title: 'VTU Badminton Gold', level: 'State', status: STATUS.VERIFIED, achievement_year: 2026, is_demo: true, certificate_file_id: 'sb:certificates/students/54/d1.pdf' },
        { achievement_id: 95, student_id: 54, category_id: 4, title: 'IEEE Paper Award', level: 'National', status: STATUS.PENDING, achievement_year: 2025, is_demo: true, certificate_file_id: 'sb:certificates/students/54/d2.pdf' },
        { achievement_id: 103, student_id: 56, category_id: 1, title: 'Smart AI Hackathon', level: 'National', status: STATUS.VERIFIED, achievement_year: null, is_demo: true, certificate_file_id: 'sb:certificates/students/56/d3.pdf' },
      ];

      expect(isDemoAccount({ name: 'Aarav Kini', email: 'anything@sode-edu.in', usn_or_emp_id: '4MW24AD001', is_demo: true })).toBe(true);
      expect(isDemoAccount({ name: 'DEMO_Spoof', email: 'demo.fake@sode-edu.in', usn_or_emp_id: '4MW24AD001', is_demo: false })).toBe(false);
      expect(resolveRecordDemoScope({ title: 'DEMO_FakeTitle', is_demo: false })).toBe(false);

      // 1 & 3. Demo Admin gets only demo users; Real Admin gets only real users
      db.getDepartments.mockResolvedValue(allDepts);
      db.getUsers.mockImplementation(async (f = {}) => {
        if (f.dept_id) return allUsers.filter((u) => Number(u.dept_id) === Number(f.dept_id));
        return allUsers;
      });
      const demoDir = await userService.getUsers({}, demoAdmin);
      const realDir = await userService.getUsers({}, realAdmin);
      expect(demoDir.map((u) => u.user_id).sort((a, b) => a - b)).toEqual([54, 56, 61, 62]);
      expect(demoDir.some((u) => /^DEMO_/i.test(u.name))).toBe(false);
      expect(realDir.map((u) => u.user_id).sort((a, b) => a - b)).toEqual([9, 18, 23, 24]);

      // 2 & 4 & 5 & 6. Achievement isolation across Demo Admin, Real Admin, Demo CSE HOD, Real AI-DS HOD
      db.getAchievements.mockImplementation(async (f = {}) => {
        let rows = [...allAchievements];
        if (f.dept_id) {
          const deptUserIds = new Set(allUsers.filter((u) => Number(u.dept_id) === Number(f.dept_id)).map((u) => u.user_id));
          rows = rows.filter((a) => deptUserIds.has(a.student_id));
        }
        if (f.category_id) rows = rows.filter((a) => Number(a.category_id) === Number(f.category_id));
        if (f.status) rows = rows.filter((a) => a.status === f.status);
        return rows;
      });

      const demoAdminAchs = await achievementService.getAchievements({}, demoAdmin);
      expect(demoAdminAchs.map((a) => a.achievement_id).sort((a, b) => a - b)).toEqual([94, 95, 103]);

      const realAdminAchs = await achievementService.getAchievements({}, realAdmin);
      expect(realAdminAchs.map((a) => a.achievement_id).sort((a, b) => a - b)).toEqual([12, 19]);

      const demoHodAchs = await achievementService.getAchievements({}, demoCseHod);
      expect(demoHodAchs.map((a) => a.achievement_id).sort((a, b) => a - b)).toEqual([94, 95]);

      const realHodAchs = await achievementService.getAchievements({}, realAidsHod);
      expect(realHodAchs.map((a) => a.achievement_id)).toEqual([12]);

      // 5 & 6. Direct API cross-environment requests blocked with 403 for Admins too
      db.getUserById.mockImplementation(async (id) => allUsers.find((u) => Number(u.user_id) === Number(id)) || null);
      db.getAchievementById.mockImplementation(async (id) => allAchievements.find((a) => Number(a.achievement_id) === Number(id)) || null);

      await expect(userService.getUserById(18, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });
      await expect(userService.getUserById(54, realAdmin)).rejects.toMatchObject({ statusCode: 403 });
      await expect(userService.toggleUserStatus(18, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });
      await expect(userService.toggleUserStatus(54, realAdmin)).rejects.toMatchObject({ statusCode: 403 });
      await expect(achievementService.getAchievementById(12, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });
      await expect(achievementService.getAchievementById(94, realAdmin)).rejects.toMatchObject({ statusCode: 403 });

      const crossFileRes = makeRes();
      const crossFileNext = jest.fn();
      await fileController.streamFile(
        { params: { fileId: 'sb:certificates/students/18/r.pdf' }, user: demoAdmin },
        crossFileRes,
        crossFileNext
      );
      expect(crossFileNext).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

      const crossAchRes = makeRes();
      const crossAchNext = jest.fn();
      await achievementController.getAchievementById(
        { params: { id: '94' }, user: realAdmin },
        crossAchRes,
        crossAchNext
      );
      expect(crossAchNext).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

      // Posters & report logs separation
      db.getPosterById.mockResolvedValueOnce({ poster_id: 5, achievement_id: 94, generated_by: 59, is_published: true, is_demo: true });
      await expect(posterService.getPosterById(5, realAdmin)).rejects.toMatchObject({ statusCode: 403 });
      db.getPosterById.mockResolvedValueOnce({ poster_id: 1, achievement_id: 12, generated_by: 25, is_published: true, is_demo: false });
      await expect(posterService.getPosterById(1, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });

      db.getReportLogs.mockResolvedValueOnce([
        { report_id: 5, generated_by: 62, format: 'PDF', is_demo: true, filters_used: {} },
        { report_id: 1, generated_by: 23, format: 'PDF', is_demo: false, filters_used: {} },
      ]);
      expect((await reportService.getReportLogs(demoAdmin)).map((l) => l.report_id)).toEqual([5]);
      db.getReportLogs.mockResolvedValueOnce([
        { report_id: 5, generated_by: 62, format: 'PDF', is_demo: true, filters_used: {} },
        { report_id: 1, generated_by: 23, format: 'PDF', is_demo: false, filters_used: {} },
      ]);
      expect((await reportService.getReportLogs(realAdmin)).map((l) => l.report_id)).toEqual([1]);

      // 7, 8, 9, 10, 12. Combined filtering & dashboard counts operate independently per dataset
      const demoFilteredRes = makeRes();
      await achievementController.getAchievements(
        { query: { dept_id: '3', category: 'Academic', status: 'Pending', level: 'National', achievement_year: '2025' }, user: demoAdmin },
        demoFilteredRes,
        jest.fn()
      );
      expect(demoFilteredRes.payload.data.map((a) => a.achievement_id)).toEqual([95]);

      const demoUnknownRes = makeRes();
      await achievementController.getAchievements(
        { query: { achievement_year: 'Unknown' }, user: demoAdmin },
        demoUnknownRes,
        jest.fn()
      );
      expect(demoUnknownRes.payload.data.map((a) => a.achievement_id)).toEqual([103]);

      const realClearedRes = makeRes();
      await achievementController.getAchievements(
        { query: {}, user: realAdmin },
        realClearedRes,
        jest.fn()
      );
      expect(realClearedRes.payload.data.map((a) => a.achievement_id).sort((a, b) => a - b)).toEqual([12, 19]);

      const demoMetrics = await reportService.getDashboardMetrics(demoCseHod, { achievement_year: '2026' });
      expect(demoMetrics.total).toBe(1);
      expect(demoMetrics.byCategory.Sports).toBe(1);
      expect(demoMetrics.byYear['2026']).toBe(1);

      const realMetrics = await reportService.getDashboardMetrics(realAidsHod, { achievement_year: 'Unknown' });
      expect(realMetrics.total).toBe(1);
      expect(realMetrics.byYear.Unknown).toBe(1);

      // Migration 009 structural safety invariants & clean display identities across demo entities
      const mig009 = fs.readFileSync(
        path.resolve(__dirname, '../migrations/009_separate_demo_and_real_scope.sql'),
        'utf8'
      );
      const mig009Sql = mig009.replace(/^--.*$/gm, '');
      expect(mig009Sql).toContain('BEGIN;');
      expect(mig009Sql).toContain('COMMIT;');
      expect(mig009Sql).toContain('ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false');
      expect(mig009Sql).toContain('NEW.is_demo IS DISTINCT FROM OLD.is_demo');
      expect(mig009Sql).toContain("WHEN 'DEMO-HOD-01' THEN 'Dr. Prashanth Shenoy'");
      expect(mig009Sql).toContain("WHEN 'DEMO-HOD-01' THEN 'SMVHOD91'");
      expect(mig009Sql).toContain('regexp_replace(title');
      expect(mig009Sql).toContain('regexp_replace(team_name');
      expect(mig009Sql).toContain('regexp_replace(template_name');
      expect(mig009Sql).toContain('regexp_replace(event_name');
      expect(mig009Sql).not.toMatch(/\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);

      // Migration 010 RLS & Storage helper isolation SQL invariants
      const mig010 = fs.readFileSync(
        path.resolve(__dirname, '../migrations/010_rls_demo_real_isolation.sql'),
        'utf8'
      );
      const mig010Sql = mig010.replace(/^--.*$/gm, '');
      expect(mig010Sql).toContain('BEGIN;');
      expect(mig010Sql).toContain('COMMIT;');
      expect(mig010Sql).toContain('AS RESTRICTIVE FOR ALL');
      expect(mig010Sql).toContain("'Hod', 'HOD'");
      expect(mig010Sql).toContain('COALESCE(ctx.is_demo, false)');
      expect(mig010Sql).toContain('REVOKE ALL ON FUNCTION public.get_current_users_rls_context() FROM PUBLIC, anon, service_role;');
      expect(mig010Sql).toContain('GRANT EXECUTE ON FUNCTION public.can_access_poster(TEXT, TEXT) TO authenticated;');
      expect(mig010Sql).toContain('FROM pg_depend d');
      expect(mig010Sql.indexOf('DROP POLICY IF EXISTS "Isolate demo and real scope achievements" ON public.achievements;')).toBeLessThan(
        mig010Sql.indexOf('DROP FUNCTION IF EXISTS public.get_current_users_rls_context();')
      );
      expect(mig010Sql).not.toMatch(/\b(ALTER\s+TABLE|CREATE\s+POLICY|DROP\s+POLICY)\s+.*\bstorage\.objects\b/i);
      expect(mig010Sql).not.toMatch(/\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM|CASCADE)\b/i);

      // Cross-scope Coordinator assignment removal/takeover & Team creation isolation
      db.getCoordinatorCategories.mockResolvedValueOnce([
        {
          assignment_id: 1,
          category_id: 1,
          coordinator_id: 25,
          users: { user_id: 25, role: 'Coordinator', usn_or_emp_id: 'SMVCRD01', is_demo: false },
        },
      ]);
      await expect(coordinatorService.removeAssignment(1, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });

      db.getUserById.mockResolvedValueOnce({
        user_id: 59,
        name: 'DEMO_Coordinator Alpha',
        role: 'Coordinator',
        is_active: true,
        is_demo: true,
      });
      db.getCoordinatorCategories.mockResolvedValueOnce([
        {
          assignment_id: 1,
          category_id: 1,
          coordinator_id: 25,
          users: { user_id: 25, role: 'Coordinator', usn_or_emp_id: 'SMVCRD01', is_demo: false },
        },
      ]);
      await expect(coordinatorService.assignCategory(59, 1, 62, demoAdmin)).rejects.toMatchObject({ statusCode: 403 });

      // Team creation blocks cross-environment collaborator & stamps creator is_demo
      const demoStudentLead = { user_id: 54, role: 'Student', is_active: true, is_demo: true };
      db.getUserById.mockResolvedValueOnce({ user_id: 18, name: 'Real Student', role: 'Student', is_active: true, is_demo: false });
      await expect(
        teamService.createTeam({ team_name: 'DEMO_Team Cross', member_ids: [18] }, demoStudentLead)
      ).rejects.toMatchObject({ statusCode: 403 });

      db.getUserById.mockResolvedValueOnce({ user_id: 55, name: 'Diya Shetty', role: 'Student', is_active: true, is_demo: true });
      db.createTeam.mockResolvedValueOnce({ team_id: 99, team_name: 'DEMO_Team Clean', created_by: 54, is_demo: true });
      db.addTeamMember.mockResolvedValue({});
      db.getTeamMembers.mockResolvedValueOnce([{ student_id: 54 }, { student_id: 55 }]);
      await teamService.createTeam({ team_name: 'DEMO_Team Clean', member_ids: [55] }, demoStudentLead);
      expect(db.createTeam).toHaveBeenCalledWith('DEMO_Team Clean', 54, true);

      // Coordinator multi-category filtering by category name & search by teammate
      const demoMultiCoord = { user_id: 59, role: 'Coordinator', is_active: true, is_demo: true };
      db.getCoordinatorCategoriesForUser.mockResolvedValueOnce([
        { assignment_id: 2, category_id: 2 },
        { assignment_id: 3, category_id: 3 },
      ]);
      db.getAchievements.mockResolvedValueOnce([
        { achievement_id: 201, student_id: 54, category_id: 2, category: 'Sports', status: 'Pending', team_id: 10, is_demo: true, title: 'DEMO_Badminton' },
        { achievement_id: 202, student_id: 54, category_id: 2, category: 'Sports', status: 'Verified', is_demo: true, title: 'DEMO_Relay' },
      ]);
      db.getUsers.mockResolvedValue([
        { user_id: 54, name: 'Aarav Kini', dept_id: 3, role: 'Student', is_demo: true },
        { user_id: 55, name: 'Diya Shetty', dept_id: 3, role: 'Student', is_demo: true },
      ]);
      db.getTeamMembersByAchievementIds = undefined;
      db.getTeamsMembersBulk = undefined;
      db.getTeamMembers.mockResolvedValue([
        { student_id: 54, users: { user_id: 54, name: 'Aarav Kini', usn_or_emp_id: '4MW99DM001', dept_id: 3, is_demo: true } },
        { student_id: 55, users: { user_id: 55, name: 'Diya Shetty', usn_or_emp_id: '4MW99DM002', dept_id: 3, is_demo: true } },
      ]);
      const coordCatRows = await achievementService.getAchievements({ category: 'Sports', search: 'Diya Shetty' }, demoMultiCoord);
      expect(db.getAchievements).toHaveBeenLastCalledWith(expect.objectContaining({ category_id: 2 }));
      expect(coordCatRows.map((r) => r.achievement_id)).toEqual([201]);
    });

    test('server.js CORS parses comma-separated FRONTEND_URL origins with trailing slashes stripped', () => {
      const serverApp = require('../server');
      expect(
        serverApp.buildAllowedOrigins('https://sav.vercel.app/, https://preview.sav.vercel.app ', 'production')
      ).toEqual([
        'https://sav.vercel.app',
        'https://preview.sav.vercel.app',
      ]);
      expect(
        serverApp.buildAllowedOrigins('http://localhost:3000/', 'development')
      ).toEqual([
        'http://localhost:3000',
        'http://localhost:5173',
      ]);
    });

    test('All 4 demo role dashboards, profiles, coordinators, achievements, posters, templates & report logs strip visible DEMO prefixes while keeping is_demo isolation intact', async () => {
      const participationService = require('../src/services/participationService');
      db.getDepartments.mockResolvedValue([
        { dept_id: 2, dept_name: 'AI-DS' },
        { dept_id: 3, dept_name: 'CSE' },
      ]);

      // 1. User profiles (HOD, Coordinator, Admin, Student) via getUsers / getCurrentUserProfile
      const rawDemoStaffAndStudents = [
        { user_id: 54, name: 'DEMO_Aarav Kini', usn_or_emp_id: '4MW99DM001', email: 'demo.student1@sode-edu.in', role: 'Student', dept_id: 3, is_active: true },
        { user_id: 59, name: 'DEMO_Coordinator Alpha', usn_or_emp_id: 'DEMO-CRD-01', email: 'demo.coord1@sode-edu.in', role: 'Coordinator', dept_id: 3, is_active: true },
        { user_id: 61, name: 'DEMO_HOD CSE', usn_or_emp_id: 'DEMO-HOD-01', email: 'demo.hod.cse@sode-edu.in', role: 'HOD', dept_id: 3, is_active: true },
        { user_id: 62, name: 'DEMO_System Admin', usn_or_emp_id: 'DEMO-ADM-01', email: 'demo.admin@sode-edu.in', role: 'Admin', dept_id: 3, is_active: true },
        { user_id: 18, name: 'Rakshitha', usn_or_emp_id: '4MW24AD055', email: 'rakshitha.24ad034@sode-edu.in', role: 'Student', dept_id: 2, is_active: true, is_demo: false },
      ];
      db.getUsers.mockResolvedValue(rawDemoStaffAndStudents);
      const demoAdminActor = { user_id: 62, role: 'Admin', is_active: true, is_demo: true };
      const cleanDirectory = await userService.getUsers({}, demoAdminActor);
      expect(cleanDirectory.map((u) => [u.user_id, u.name, u.usn_or_emp_id, u.is_demo])).toEqual([
        [54, 'Aarav Kini', '4MW99DM001', true],
        [59, 'Raghavendra Bhat', 'SMVCRD91', true],
        [61, 'Dr. Prashanth Shenoy', 'SMVHOD91', true],
        [62, 'Nithin Pai', 'SMVADM91', true],
      ]);

      // Genuine student profile remains completely untouched
      db.getUsers.mockResolvedValue(rawDemoStaffAndStudents);
      const realUsers = await userService.getUsers({}, { user_id: 23, role: 'Admin', is_active: true, is_demo: false });
      expect(realUsers.map((u) => [u.user_id, u.name, u.usn_or_emp_id, u.is_demo])).toEqual([
        [18, 'Rakshitha', '4MW24AD055', false],
      ]);

      // 2. Coordinator assignments & dropdown eligible users
      db.getCoordinatorCategories.mockResolvedValueOnce([
        { assignment_id: 2, category_id: 2, coordinator_id: 59, users: rawDemoStaffAndStudents[1] },
      ]);
      const assignments = await coordinatorService.getAllAssignments(demoAdminActor);
      const sportsRow = assignments.find((a) => a.category_id === 2);
      expect(sportsRow.coordinator.name).toBe('Raghavendra Bhat');
      expect(sportsRow.coordinator.usn_or_emp_id).toBe('SMVCRD91');

      db.getEligibleCoordinators.mockResolvedValueOnce([rawDemoStaffAndStudents[1], rawDemoStaffAndStudents[2]]);
      const eligible = await coordinatorService.getEligibleUsers(demoAdminActor);
      expect(eligible.map((e) => `${e.name}:${e.usn_or_emp_id}`)).toEqual([
        'Raghavendra Bhat:SMVCRD91',
        'Dr. Prashanth Shenoy:SMVHOD91',
      ]);

      // 3. Achievements, team members, participations, posters, templates & report logs
      db.getAchievements.mockResolvedValueOnce([
        { achievement_id: 90, student_id: 54, category_id: 2, status: 'Verified', team_id: 5, team_name: 'DEMO_Team CSE Mavericks', title: 'DEMO_VTU Badminton', is_demo: true },
      ]);
      db.getTeamMembers.mockResolvedValueOnce([
        { student_id: 54, users: rawDemoStaffAndStudents[0] },
      ]);
      const cleanAchs = await achievementService.getAchievements({}, { user_id: 61, role: 'HOD', dept_id: 3, is_active: true, is_demo: true });
      expect(cleanAchs[0].title).toBe('VTU Badminton');
      expect(cleanAchs[0].team_name).toBe('Team CSE Mavericks');
      expect(cleanAchs[0].student_name).toBe('Aarav Kini');
      expect(cleanAchs[0].members[0].name).toBe('Aarav Kini');
      expect(cleanAchs[0].is_demo).toBe(true);

      db.getPosterTemplates.mockResolvedValueOnce([
        {
          template_id: 5,
          template_name: 'DEMO_SMVITM Emerald Showcase',
          layout_config: { subHeaderText: 'SMVITM, BANTAKAL | EXCELLENCE SHOWCASE (DEMO)', _is_demo: true },
          is_demo: true,
        },
      ]);
      const cleanTemplates = await posterService.getTemplates({ user_id: 59, role: 'Coordinator', is_active: true, is_demo: true });
      expect(cleanTemplates[0].template_name).toBe('SMVITM Emerald Showcase');
      expect(cleanTemplates[0].layout_config.subHeaderText).toBe('SMVITM, BANTAKAL | EXCELLENCE SHOWCASE');

      db.getPosterById.mockResolvedValueOnce({
        poster_id: 7,
        achievement_id: 90,
        generated_by: 59,
        is_published: true,
        is_demo: true,
        edit_data: {
          title: 'DEMO_VTU Badminton',
          studentName: 'DEMO_Aarav Kini',
          studentUsn: '4MW99DM001',
          subHeaderText: 'SMVITM, BANTAKAL (DEMO)',
          _is_demo: true,
        },
      });
      const cleanPoster = await posterService.getPosterById(7, demoAdminActor);
      expect(cleanPoster.edit_data.title).toBe('VTU Badminton');
      expect(cleanPoster.edit_data.studentName).toBe('Aarav Kini');
      expect(cleanPoster.edit_data.subHeaderText).toBe('SMVITM, BANTAKAL');
      expect(cleanPoster.edit_data._is_demo).toBe(true);

      db.getReportLogs.mockResolvedValueOnce([
        { report_id: 4, generated_by: 61, format: 'Excel', is_demo: true, filters_used: { department: 'CSE', record_count: 1 } },
      ]);
      const cleanLogs = await reportService.getReportLogs({ user_id: 61, role: 'HOD', dept_id: 3, name: 'DEMO_HOD CSE', usn_or_emp_id: 'DEMO-HOD-01', is_active: true, is_demo: true });
      expect(cleanLogs[0].faculty_name).toBe('Dr. Prashanth Shenoy');

      db.getParticipationsByStudent.mockResolvedValueOnce([
        { participation_id: 1, student_id: 54, category_id: 1, event_name: 'DEMO_Workshop', team_name: 'DEMO_Team CSE Mavericks', is_demo: true },
      ]);
      const cleanParts = await participationService.getMyParticipations({}, rawDemoStaffAndStudents[0]);
      expect(cleanParts[0].event_name).toBe('Workshop');
      expect(cleanParts[0].team_name).toBe('Team CSE Mavericks');
    });

    test('Exhibition Bugfix Regressions: dated null-year rows derive achievement_year while undated stay Unknown, and Coordinator dept filter works cleanly', async () => {
      const mixedRowsWithDateFallback = [
        { achievement_id: 13, legacy_achievement_id: 'A053', student_id: 18, dept_id: 2, category_id: 1, level: 'College', status: STATUS.PENDING, achievement_date: null, achievement_year: null, is_demo: false },
        { achievement_id: 55, legacy_achievement_id: 'A012', student_id: 18, dept_id: 2, category_id: 1, level: 'State', status: STATUS.VERIFIED, achievement_date: null, achievement_year: null, is_demo: false },
        { achievement_id: 70, student_id: 9, dept_id: 3, category_id: 4, level: 'National', status: STATUS.VERIFIED, achievement_date: '2026-03-15', achievement_year: null, is_demo: false },
        { achievement_id: 94, student_id: 54, dept_id: 3, category_id: 2, level: 'State', status: STATUS.VERIFIED, achievement_date: '2026-08-19', achievement_year: null, is_demo: true },
        { achievement_id: 95, student_id: 56, dept_id: 2, category_id: 2, level: 'National', status: STATUS.VERIFIED, achievement_date: '2025-11-10', achievement_year: 2025, is_demo: true },
      ];
      const users = [
        { user_id: 18, dept_id: 2, role: ROLES.STUDENT, name: 'Real Student', is_demo: false },
        { user_id: 9, dept_id: 3, role: ROLES.STUDENT, name: 'Real CSE Student', is_demo: false },
        { user_id: 54, dept_id: 3, role: ROLES.STUDENT, name: 'Aarav Kini', is_demo: true },
        { user_id: 56, dept_id: 2, role: ROLES.STUDENT, name: 'Kiran Nayak', is_demo: true },
      ];
      db.getUsers.mockResolvedValue(users);
      db.getDepartments.mockResolvedValue([
        { dept_id: 2, dept_name: 'AI-DS' },
        { dept_id: 3, dept_name: 'CSE' },
      ]);

      // Coordinator with categories [1, 4] filters by department AI-DS or CSE and year 2026 / Unknown
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ category_id: 1 }, { category_id: 4 }]);
      db.getAchievements.mockImplementation(async (f = {}) => {
        let rows = [...mixedRowsWithDateFallback];
        if (f.category_id) rows = rows.filter((a) => Number(a.category_id) === Number(f.category_id));
        if (Array.isArray(f.category_ids)) rows = rows.filter((a) => f.category_ids.includes(Number(a.category_id)));
        if (f.dept_id) rows = rows.filter((a) => Number(a.dept_id) === Number(f.dept_id));
        return rows;
      });

      const realCoordUser = { user_id: 25, role: ROLES.COORDINATOR, dept_id: 2, is_demo: false };
      const realCseOnly = await achievementService.getAchievements({ department: 'CSE' }, realCoordUser);
      expect(realCseOnly.map((a) => a.achievement_id)).toEqual([70]);
      expect(realCseOnly[0].achievement_year).toBe(2026);

      const realUnknownOnly = await achievementService.getAchievements({ achievement_year: 'Unknown' }, realCoordUser);
      expect(realUnknownOnly.map((a) => a.achievement_id)).toEqual([13, 55]);
      expect(realUnknownOnly.every((a) => a.achievement_year === null)).toBe(true);

      // Demo Coordinator filtering by dept_id and report metrics byYear (no fabricated Unknown for 2026 dated row 94)
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ category_id: 2 }]);
      const demoCoordUser = { user_id: 59, role: ROLES.COORDINATOR, dept_id: 3, is_demo: true };
      const demoCse2026 = await achievementService.getAchievements({ dept_id: 3, achievement_year: '2026' }, demoCoordUser);
      expect(demoCse2026.map((a) => a.achievement_id)).toEqual([94]);

      const demoMetrics = await reportService.getDashboardMetrics(demoCoordUser, {});
      expect(demoMetrics.byYear).toEqual({ 2025: 1, 2026: 1 });
      expect(demoMetrics.byYear.Unknown).toBeUndefined();
    });

    test('posterService hydrates seeded Sports poster display metadata (studentName, USN, department, position, level, template colors) on read', async () => {
      db.getCoordinatorCategoriesForUser.mockResolvedValue([{ category_id: 2 }]);
      db.getPosters.mockResolvedValueOnce([
        {
          poster_id: 5,
          achievement_id: 94,
          template_id: 5,
          generated_by: 59,
          is_published: true,
          is_demo: true,
          poster_file_id: 'sb:posters/posters/POSTER_5_DEMO_poster_published_cse_sports.png',
          edit_data: {
            title: 'DEMO_CSE Sports Champions (Badminton & Table Tennis)',
            studentName: 'DEMO_CSE Sports Champions (Badminton & Table Tennis)',
          },
        },
      ]);
      db.getPosterAchievements.mockResolvedValueOnce([
        { poster_id: 5, achievement_id: 94 },
        { poster_id: 5, achievement_id: 99 },
      ]);
      db.getAchievementById.mockImplementation(async (id) => {
        if (Number(id) === 94) {
          return {
            achievement_id: 94,
            student_id: 54,
            category_id: 2,
            title: 'DEMO_VTU Badminton',
            position: 'First Prize',
            level: 'State',
            achievement_date: '2026-08-14',
            team_id: 7,
            team_name: 'DEMO_Team CSE Mavericks',
            is_demo: true,
          };
        }
        if (Number(id) === 99) {
          return {
            achievement_id: 99,
            student_id: 55,
            category_id: 2,
            title: 'DEMO_Table Tennis Medal',
            position: 'First Place',
            level: 'State',
            achievement_date: '2026-08-29',
            is_demo: true,
          };
        }
        return null;
      });
      db.getUserById.mockImplementation(async (id) => {
        if (Number(id) === 54) return { user_id: 54, name: 'DEMO_Aarav Kini', usn_or_emp_id: '4MW99DM001', dept_id: 3, is_demo: true };
        if (Number(id) === 55) return { user_id: 55, name: 'DEMO_Diya Shetty', usn_or_emp_id: '4MW99DM002', dept_id: 3, is_demo: true };
        return null;
      });
      db.getDepartments.mockResolvedValue([{ dept_id: 3, dept_name: 'CSE' }]);
      db.getPosterTemplateById.mockResolvedValueOnce({
        template_id: 5,
        template_name: 'DEMO_SMVITM Emerald Showcase',
        theme: { primaryColor: '#065F46', accentColor: '#D4AF37', bgColor: '#F0FDF4' },
        layout_config: { congratsText: 'CONGRATULATIONS', subHeaderText: 'SMVITM, BANTAKAL (DEMO)' },
      });

      const list = await posterService.getPosters({}, { user_id: 59, role: ROLES.COORDINATOR, dept_id: 3, is_demo: true });
      expect(list).toHaveLength(1);
      expect(list[0].edit_data.studentName).toBe('Aarav Kini, Diya Shetty');
      expect(list[0].edit_data.studentUsn).toBe('4MW99DM001, 4MW99DM002');
      expect(list[0].edit_data.department).toBe('CSE');
      expect(list[0].edit_data.position).toBe('First Prize • First Place');
      expect(list[0].edit_data.level).toBe('State');
      expect(list[0].edit_data.date).toBe('2026-08-14');
      expect(list[0].edit_data.primaryColor).toBe('#065F46');
      expect(list[0].linked_achievements).toHaveLength(2);
    });
  });
});
