'use strict';

const achievementService = require('../src/services/achievementService');
const emailService = require('../src/services/emailService');
const fileController = require('../src/controllers/fileController');
const fileService = require('../src/services/fileService');
const db = require('../src/integrations/supabase/db');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/services/fileService');

describe('Phase 2 Implementation Enhancements & Regression Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. TEAM ACHIEVEMENT VISIBILITY
  // =========================================================================
  describe('Team Achievement Visibility (Lead vs Non-Lead vs Non-Member)', () => {
    const teamLeadUser = { user_id: 10, role: ROLES.STUDENT, name: 'Suhas Rao' };
    const teamMemberUser = { user_id: 11, role: ROLES.STUDENT, name: 'Ananya Rao' };
    const nonMemberUser = { user_id: 12, role: ROLES.STUDENT, name: 'Vikram Prabhu' };

    const sharedTeamAchievement = {
      achievement_id: 501,
      student_id: 10, // Team lead
      team_id: 99,
      title: 'Smart India Hackathon 2026',
      category_id: 1,
      level: 'National',
      position: 'First Place',
      achievement_date: '2026-10-15',
      certificate_file_id: 'CERT_123',
      status: STATUS.VERIFIED,
    };

    const privateIndividualAchievement = {
      achievement_id: 502,
      student_id: 10,
      team_id: null,
      title: 'Solo Coding Contest',
      category_id: 1,
      level: 'State',
      position: 'Second Place',
      achievement_date: '2026-09-10',
      certificate_file_id: 'CERT_456',
      status: STATUS.VERIFIED,
    };

    test('Team lead queries achievements and receives shared team achievement', async () => {
      db.getAchievements.mockImplementation(async (filters) => {
        if (filters.student_id === 10) {
          return [sharedTeamAchievement, privateIndividualAchievement];
        }
        return [];
      });

      const list = await achievementService.getAchievements({}, teamLeadUser);
      expect(db.getAchievements).toHaveBeenCalledWith(expect.objectContaining({ student_id: 10 }));
      expect(list).toHaveLength(2);
      expect(list[0].achievement_id).toBe(501);
      expect(list[0].type).toBe('Team');
      expect(list[0].category).toBe('Technical');
      expect(list[0].certificate_url).toContain('CERT_123');
    });

    test('Non-lead team member receives the shared team achievement without duplicates', async () => {
      db.getAchievements.mockImplementation(async (filters) => {
        if (filters.student_id === 11) {
          // db.getAchievements resolves team_members and includes team_id 99
          return [sharedTeamAchievement];
        }
        return [];
      });

      const list = await achievementService.getAchievements({}, teamMemberUser);
      expect(db.getAchievements).toHaveBeenCalledWith(expect.objectContaining({ student_id: 11 }));
      expect(list).toHaveLength(1);
      expect(list[0].achievement_id).toBe(501);
      expect(list[0].type).toBe('Team');
      // Must not receive duplicates
      const uniqueIds = new Set(list.map(a => a.achievement_id));
      expect(uniqueIds.size).toBe(list.length);
    });

    test('Non-member student does not see the team achievement or private achievement', async () => {
      db.getAchievements.mockImplementation(async (filters) => {
        if (filters.student_id === 12) {
          return [];
        }
        return [sharedTeamAchievement];
      });

      const list = await achievementService.getAchievements({}, nonMemberUser);
      expect(list).toHaveLength(0);
    });

    test('getAchievementById allows non-lead team member to view shared record', async () => {
      db.getAchievementById.mockResolvedValue(sharedTeamAchievement);
      db.getTeamMembers.mockResolvedValue([
        { student_id: 10, users: { name: 'Suhas Rao', usn_or_emp_id: '4MW24AD055' } },
        { student_id: 11, users: { name: 'Ananya Rao', usn_or_emp_id: '4MW24CS091' } },
      ]);

      const result = await achievementService.getAchievementById(501, teamMemberUser);
      expect(result.achievement_id).toBe(501);
      expect(result.type).toBe('Team');
      expect(result.members).toHaveLength(2);
      expect(result.members[0].is_lead).toBe(true);
      expect(result.members[1].is_lead).toBe(false);
    });

    test('getAchievementById blocks non-member student with 403', async () => {
      db.getAchievementById.mockResolvedValue(sharedTeamAchievement);
      db.getTeamMembers.mockResolvedValue([
        { student_id: 10, users: { name: 'Suhas Rao' } },
        { student_id: 11, users: { name: 'Ananya Rao' } },
      ]);

      await expect(achievementService.getAchievementById(501, nonMemberUser)).rejects.toMatchObject({
        statusCode: 403,
        message: expect.stringContaining('Access denied'),
      });
    });
  });

  // =========================================================================
  // 2. SERVER-SIDE DUPLICATE SUBMISSION PREVENTION
  // =========================================================================
  describe('Server-Side Duplicate Submission Prevention', () => {
    const studentUser = { user_id: 10, role: ROLES.STUDENT, name: 'Suhas Rao' };

    test('blocks duplicate submission by same student with 409 Conflict', async () => {
      db.findPotentialDuplicateAchievements.mockResolvedValue([
        {
          achievement_id: 501,
          student_id: 10,
          title: 'Smart India Hackathon 2026',
          achievement_date: '2026-10-15',
          status: STATUS.PENDING,
        },
      ]);

      const payload = {
        title: 'Smart India Hackathon 2026',
        category: 'Technical',
        level: 'National',
        position: 'First Place',
        achievement_date: '2026-10-15',
        type: 'Individual',
        certificate_file_id: 'CERT_NEW',
      };

      await expect(achievementService.createAchievement(payload, studentUser)).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('Duplicate submission detected'),
      });

      expect(db.createAchievement).not.toHaveBeenCalled();
    });

    test('blocks teammate from submitting duplicate achievement for same event', async () => {
      const teammateUser = { user_id: 11, role: ROLES.STUDENT, name: 'Ananya Rao' };

      // Existing team achievement with student_id = 10, team_id = 99
      db.findPotentialDuplicateAchievements.mockResolvedValue([
        {
          achievement_id: 501,
          student_id: 10,
          team_id: 99,
          title: 'Robotics Challenge 2026',
          achievement_date: '2026-11-20',
          status: STATUS.VERIFIED,
        },
      ]);

      // Team 99 includes member 11
      db.getTeamMembers.mockResolvedValue([
        { student_id: 10 },
        { student_id: 11 },
      ]);

      const payload = {
        title: 'Robotics Challenge 2026',
        category: 'Technical',
        level: 'State',
        position: 'Runner Up',
        achievement_date: '2026-11-20',
        type: 'Individual',
        certificate_file_id: 'CERT_TEAM_DUP',
      };

      await expect(achievementService.createAchievement(payload, teammateUser)).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('Duplicate submission detected'),
      });

      expect(db.createAchievement).not.toHaveBeenCalled();
    });

    test('allows legitimate submission by different student for same event', async () => {
      const otherStudent = { user_id: 20, role: ROLES.STUDENT, name: 'Other Student' };

      db.findPotentialDuplicateAchievements.mockResolvedValue([
        {
          achievement_id: 501,
          student_id: 10, // Belongs to student 10, NOT student 20
          team_id: null,
          title: 'National Coding Olympiad',
          achievement_date: '2026-11-01',
          status: STATUS.VERIFIED,
        },
      ]);

      db.createAchievement.mockResolvedValue({
        achievement_id: 505,
        student_id: 20,
        title: 'National Coding Olympiad',
        achievement_date: '2026-11-01',
        status: STATUS.PENDING,
      });

      const payload = {
        title: 'National Coding Olympiad',
        category: 'Academic',
        level: 'National',
        position: 'Third Place',
        achievement_date: '2026-11-01',
        type: 'Individual',
        certificate_file_id: 'CERT_OTHER',
      };

      const result = await achievementService.createAchievement(payload, otherStudent);
      expect(result.achievement_id).toBe(505);
      expect(db.createAchievement).toHaveBeenCalled();
    });

    test('allows resubmission if previous achievement was Rejected', async () => {
      // neq('status', 'Rejected') in db filter means findPotentialDuplicateAchievements returns empty
      db.findPotentialDuplicateAchievements.mockResolvedValue([]);

      db.createAchievement.mockResolvedValue({
        achievement_id: 506,
        student_id: 10,
        title: 'Sports Day 100m Sprint',
        achievement_date: '2026-08-15',
        status: STATUS.PENDING,
      });

      const payload = {
        title: 'Sports Day 100m Sprint',
        category: 'Sports',
        level: 'College',
        position: 'Gold Medal',
        achievement_date: '2026-08-15',
        type: 'Individual',
        certificate_file_id: 'CERT_CORRECTED',
      };

      const result = await achievementService.createAchievement(payload, studentUser);
      expect(result.achievement_id).toBe(506);
      expect(db.createAchievement).toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 3. FILE CONTROLLER CLEANUP & UPLOAD VALIDATION
  // =========================================================================
  describe('File Controller Upload & Duplicate Cleanup Verification', () => {
    test('fileController has exactly one uploadEventPhoto definition', () => {
      expect(typeof fileController.uploadEventPhoto).toBe('function');
      expect(typeof fileController.uploadCertificate).toBe('function');
      expect(typeof fileController.uploadPhoto).toBe('function');
      expect(typeof fileController.uploadPoster).toBe('function');
      expect(typeof fileController.getFileMetadata).toBe('function');
      expect(typeof fileController.streamFile).toBe('function');

      // Check keys on fileController object
      const keys = Object.keys(fileController);
      const eventPhotoKeys = keys.filter(k => k === 'uploadEventPhoto');
      expect(eventPhotoKeys).toHaveLength(1);
    });

    test('uploadEventPhoto binds stage_photo_file_id to achievement when achievement_id is provided', async () => {
      fileService.uploadEventPhoto.mockResolvedValue({
        fileId: 'EVENT_PHOTO_999',
        name: 'prize_photo.jpg',
      });

      db.updateAchievement.mockResolvedValue({ achievement_id: 10, stage_photo_file_id: 'EVENT_PHOTO_999' });

      const req = {
        file: { buffer: Buffer.from('fake-image'), originalname: 'prize.jpg', mimetype: 'image/jpeg' },
        user: { user_id: 10 },
        body: { achievement_id: '10' },
      };

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const next = jest.fn();

      await fileController.uploadEventPhoto(req, res, next);

      expect(fileService.uploadEventPhoto).toHaveBeenCalledWith(req.file, req.user, { achievementId: 10 });
      expect(db.updateAchievement).toHaveBeenCalledWith(10, { stage_photo_file_id: 'EVENT_PHOTO_999' });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({ fileId: 'EVENT_PHOTO_999' }),
        })
      );
    });

    test('uploadEventPhoto returns 400 when no file is uploaded', async () => {
      const req = { file: null, user: { user_id: 10 }, body: {} };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const next = jest.fn();

      await fileController.uploadEventPhoto(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.stringContaining('No file uploaded'),
        })
      );
    });
  });

  // =========================================================================
  // 4. POSTER EMAIL SERVICE WORKFLOW
  // =========================================================================
  describe('Poster Email Dispatch Service', () => {
    const coordinatorUser = { user_id: 2, role: ROLES.COORDINATOR, name: 'Dr. Renita Monis' };

    test('validates recipient list and simulates poster email delivery in test environment', async () => {
      const result = await emailService.sendPosterEmail(
        {
          posterId: 101,
          to: ['student1@sode-edu.in', 'student2@sode-edu.in'],
          cc: 'coordinator@sode-edu.in',
          subject: 'Congratulations on Hackathon 2026!',
          message: 'Here is your official poster.',
          includeLink: true,
        },
        coordinatorUser
      );

      expect(result.success).toBe(true);
      expect(result.count).toBe(2);
      expect(result.recipients).toEqual(['student1@sode-edu.in', 'student2@sode-edu.in']);
      expect(result.cc).toBe('coordinator@sode-edu.in');
      expect(result.isMock).toBe(true); // Guarantees zero real email transmission
    });

    test('rejects invalid recipient email formats with 400', async () => {
      await expect(
        emailService.sendPosterEmail(
          {
            posterId: 101,
            to: ['valid@sode-edu.in', 'not-an-email'],
            subject: 'Test',
          },
          coordinatorUser
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Invalid email address format'),
      });
    });

    test('enforces maximum 20 recipients per poster announcement', async () => {
      const excessiveRecipients = Array.from({ length: 25 }, (_, i) => `student${i}@sode-edu.in`);

      await expect(
        emailService.sendPosterEmail(
          {
            posterId: 101,
            to: excessiveRecipients,
            subject: 'Test',
          },
          coordinatorUser
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Maximum of 20 recipients permitted'),
      });
    });
  });

  // =========================================================================
  // 5. PHASE 3 SECURITY REGRESSIONS: FILE OWNERSHIP, STREAMING & COORDINATOR SCOPE
  // =========================================================================
  describe('Phase 3 Security Fixes (File Ownership, Streaming & Category Scoping)', () => {
    test('blocks another student from uploading/binding a certificate to someone else achievement (403)', async () => {
      db.getAchievementById.mockResolvedValue({
        achievement_id: 77,
        student_id: 18,
        status: STATUS.PENDING,
      });

      const attackerReq = {
        file: { buffer: Buffer.from('pdf'), originalname: 'cert.pdf', mimetype: 'application/pdf' },
        user: { user_id: 99, role: ROLES.STUDENT },
        body: { achievement_id: '77' },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await fileController.uploadCertificate(attackerReq, res, next);

      expect(fileService.uploadCertificate).not.toHaveBeenCalled();
      expect(db.updateAchievement).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('blocks student B from streaming or viewing metadata of student A certificate (403)', async () => {
      db.getAchievements.mockResolvedValue([
        {
          achievement_id: 47,
          student_id: 18,
          category_id: 1,
          certificate_file_id: 'sb:certificates/students/18/CERT_123.pdf',
          team_id: null,
        },
      ]);

      const studentBReq = {
        params: { fileId: 'sb:certificates/students/18/CERT_123.pdf' },
        user: { user_id: 99, role: ROLES.STUDENT },
      };
      const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const nextMeta = jest.fn();
      const nextStream = jest.fn();

      await fileController.getFileMetadata(studentBReq, res, nextMeta);
      await fileController.streamFile(studentBReq, res, nextStream);

      expect(fileService.getFileMetadata).not.toHaveBeenCalled();
      expect(fileService.getFileStream).not.toHaveBeenCalled();
      expect(nextMeta).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
      expect(nextStream).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });

    test('blocks coordinator from reading achievement detail outside assigned category (403)', async () => {
      db.getAchievementById.mockResolvedValue({
        achievement_id: 47,
        student_id: 18,
        category_id: 2,
        status: STATUS.PENDING,
      });
      db.getCoordinatorCategory.mockResolvedValue({
        coordinator_id: 5,
        category_id: 1,
      });

      await expect(
        achievementService.getAchievementById(47, { user_id: 5, role: ROLES.COORDINATOR })
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });
});
