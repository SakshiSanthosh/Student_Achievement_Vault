'use strict';

const fs = require('fs');
const path = require('path');
const participationService = require('../src/services/participationService');
const participationController = require('../src/controllers/participationController');
const achievementService = require('../src/services/achievementService');
const verificationService = require('../src/services/verificationService');
const fileController = require('../src/controllers/fileController');
const fileService = require('../src/services/fileService');
const teamService = require('../src/services/teamService');
const { validateCreateAchievement } = require('../src/validators/achievementValidator');
const storageService = require('../src/integrations/supabase/storageService');
const db = require('../src/integrations/supabase/db');
const { ROLES } = require('../src/constants/roles');
const { STATUS } = require('../src/constants/status');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/services/teamService');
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

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((payload) => {
      res.body = payload;
      return res;
    }),
    setHeader: jest.fn(),
  };
  return res;
}

describe('Student Add Participation Workflow & Security Isolation', () => {
  const studentA = {
    user_id: 18,
    name: 'Rakshitha',
    role: ROLES.STUDENT,
    dept_id: 2,
    is_active: true,
  };

  const studentB = {
    user_id: 22,
    name: 'Teammate Student',
    role: ROLES.STUDENT,
    dept_id: 2,
    is_active: true,
  };

  const coordinator = {
    user_id: 25,
    name: 'Technical Coordinator',
    role: ROLES.COORDINATOR,
    dept_id: 2,
    is_active: true,
  };

  const hod = {
    user_id: 26,
    name: 'AI-DS HOD',
    role: ROLES.HOD,
    dept_id: 2,
    is_active: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    storageService.uploadFile.mockResolvedValue({ path: 'students/18/CERT_123_part.pdf' });
    storageService.getSignedUrl.mockResolvedValue('https://signed.example.local/cert.pdf');
    storageService.resolveAccessibleUrl.mockResolvedValue('https://signed.example.local/cert.pdf');
  });

  test('1. Student participation saves directly without verification and never creates an achievement row', async () => {
    db.createParticipation.mockImplementation(async (row) => ({
      participation_id: 101,
      ...row,
      categories: { category_name: 'Technical' },
    }));

    const req = {
      user: studentA,
      body: {
        event_name: 'National Generative AI Workshop',
        category: 'Technical',
        organizer_name: 'NITK Surathkal',
        event_date: '2026-08-18',
        level: 'National',
        place: 'Surathkal',
        description: 'Completed 2-day hands-on workshop.',
        certificate_file_id: 'sb:certificates/students/18/CERT_101_workshop.pdf',
      },
    };
    const res = createMockRes();
    const next = jest.fn();

    await participationController.createParticipation(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.participation_id).toBe(101);
    expect(res.body.data.record_type).toBe('Participation');
    expect(res.body.data.requires_verification).toBe(false);
    expect(res.body.data.verification_status).toBe('Recorded');
    expect(db.createAchievement).not.toHaveBeenCalled();
  });

  test('2. Team participation creates a team link while keeping certificate private to submitter', async () => {
    teamService.createTeam.mockResolvedValue({
      team: { team_id: 88, team_name: 'Team Bantakal', created_by: 18 },
      members: [
        { student_id: 18, users: { name: 'Rakshitha', usn_or_emp_id: '4MW24AD055', dept_id: 2 } },
        { student_id: 22, users: { name: 'Teammate Student', usn_or_emp_id: '4MW24AD056', dept_id: 2 } },
      ],
    });
    db.getTeamMembers.mockResolvedValue([
      { student_id: 18, users: { name: 'Rakshitha', usn_or_emp_id: '4MW24AD055', dept_id: 2 } },
      { student_id: 22, users: { name: 'Teammate Student', usn_or_emp_id: '4MW24AD056', dept_id: 2 } },
    ]);
    db.createParticipation.mockImplementation(async (row) => ({
      participation_id: 102,
      ...row,
      categories: { category_name: 'Technical' },
    }));

    const created = await participationService.createParticipation({
      event_name: 'Smart India Hackathon Qualifier',
      category: 'Technical',
      organizer_name: 'MoE Innovation Cell',
      event_date: '2026-09-02',
      participation_type: 'Team',
      team_name: 'Team Bantakal',
      members: [18, 22],
      certificate_file_id: 'sb:certificates/students/18/CERT_102_team.pdf',
    }, studentA);

    expect(teamService.createTeam).toHaveBeenCalledWith(
      { team_name: 'Team Bantakal', member_ids: [18, 22] },
      studentA
    );
    expect(created.team_id).toBe(88);
    expect(created.members).toHaveLength(2);
    expect(db.createAchievement).not.toHaveBeenCalled();

    // Teammate (studentB) cannot stream studentA's private certificate file
    db.getAchievements.mockResolvedValue([]);
    const streamReqB = {
      user: studentB,
      params: { fileId: 'sb:certificates/students/18/CERT_102_team.pdf' },
    };
    const streamResB = createMockRes();
    const streamNextB = jest.fn();
    await fileController.streamFile(streamReqB, streamResB, streamNextB);
    expect(streamNextB).toHaveBeenCalled();
    expect(streamNextB.mock.calls[0][0].statusCode).toBe(403);
  });

  test('3. Certificate upload stores under own student folder and rejects attaching another student reference', async () => {
    const uploaded = await fileService.uploadCertificate({
      originalname: 'participation.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('%PDF-1.4'),
    }, studentA);

    expect(uploaded.fileId).toMatch(/^sb:certificates\/students\/18\/CERT_/);
    expect(uploaded.signedUrl).toBe('https://signed.example.local/cert.pdf');

    await expect(
      participationService.createParticipation({
        event_name: 'Inter-College Coding Event',
        category: 'Technical',
        organizer_name: 'MIT Manipal',
        event_date: '2026-08-20',
        certificate_file_id: 'sb:certificates/students/22/CERT_999_other.pdf',
      }, studentA)
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test('4. Student listing filters and hydrates own participation records cleanly', async () => {
    db.getParticipationsByStudent.mockResolvedValue([
      {
        participation_id: 201,
        student_id: 18,
        category_id: 3,
        event_name: 'District Debate Meet',
        organizer_name: 'Udupi Cultural Forum',
        event_date: '2026-07-12',
        level: 'State',
        participation_type: 'Individual',
        certificate_file_id: 'sb:certificates/students/18/CERT_201.pdf',
        categories: { category_name: 'Cultural' },
      },
    ]);

    const list = await participationService.getMyParticipations({ category: 'Cultural' }, studentA);
    expect(db.getParticipationsByStudent).toHaveBeenCalledWith(18, { category_id: 3 });
    expect(list).toHaveLength(1);
    expect(list[0].category).toBe('Cultural');
    expect(list[0].certificate_url).toBe('https://signed.example.local/cert.pdf');
    expect(list[0].record_type).toBe('Participation');
    expect(list[0].requires_verification).toBe(false);
  });

  test('5. Student can edit and delete own participation record, while rejecting immutable fields and non-owners (403)', async () => {
    const existing = {
      participation_id: 301,
      student_id: 18,
      category_id: 1,
      event_name: 'Old Event Name',
      organizer_name: 'Old College',
      event_date: '2026-08-01',
      level: 'College',
      participation_type: 'Individual',
      certificate_file_id: 'sb:certificates/students/18/CERT_301.pdf',
    };
    db.getParticipationById.mockResolvedValue(existing);
    db.updateParticipation.mockImplementation(async (id, updates) => ({
      ...existing,
      ...updates,
      categories: { category_name: 'Technical' },
    }));
    db.deleteParticipation.mockResolvedValue(existing);

    // Reject immutable field tampering
    await expect(
      participationService.updateParticipation(301, { status: 'Verified' }, studentA)
    ).rejects.toMatchObject({ statusCode: 400 });

    // Owner update succeeds
    const updated = await participationService.updateParticipation(301, {
      event_name: 'Updated Symposium',
      organizer_name: 'SMVITM Bantakal',
      place: 'Main Auditorium',
    }, studentA);
    expect(updated.event_name).toBe('Updated Symposium');
    expect(updated.organizer_name).toBe('SMVITM Bantakal');

    // Cross-student read/edit/delete returns 403
    await expect(participationService.getParticipationById(301, studentB)).rejects.toMatchObject({ statusCode: 403 });
    await expect(participationService.updateParticipation(301, { event_name: 'Hijack' }, studentB)).rejects.toMatchObject({ statusCode: 403 });
    await expect(participationService.deleteParticipation(301, studentB)).rejects.toMatchObject({ statusCode: 403 });

    // Non-student roles cannot call student participation mutations
    await expect(participationService.createParticipation({
      event_name: 'Test',
      category: 'Technical',
      organizer_name: 'Org',
      event_date: '2026-08-01',
      certificate_file_id: 'sb:certificates/students/25/CERT.pdf',
    }, coordinator)).rejects.toMatchObject({ statusCode: 403 });
    await expect(participationService.getMyParticipations({}, hod)).rejects.toMatchObject({ statusCode: 403 });

    // Owner delete succeeds
    const deleted = await participationService.deleteParticipation(301, studentA);
    expect(deleted).toEqual({ deleted: true, participation_id: 301 });
    expect(db.deleteParticipation).toHaveBeenCalledWith(301);
  });

  test('6. Participation records never appear in Coordinator verification queues', async () => {
    db.getCoordinatorCategoriesForUser.mockResolvedValue([{ category_id: 1 }]);
    db.getAchievements.mockResolvedValue([
      {
        achievement_id: 901,
        student_id: 18,
        category_id: 1,
        title: 'First Prize — Hackathon',
        status: STATUS.PENDING,
        position: '1st Place',
      },
    ]);

    const pendingQueue = await verificationService.getPendingVerifications(coordinator);
    expect(db.getParticipationsByStudent).not.toHaveBeenCalled();
    expect(pendingQueue.every((item) => item.achievement_id != null && item.status === STATUS.PENDING)).toBe(true);
  });

  test('7. Ordinary prize/award achievements still enforce prize validation and start Pending', async () => {
    const { errors } = validateCreateAchievement({
      title: 'Participation Certificate in Workshop',
      category: 'Technical',
      level: 'College',
      position: 'Participant',
      achievement_date: '2026-08-18',
      description: 'Attended workshop session',
    });
    expect(errors.length).toBeGreaterThan(0);

    db.findPotentialDuplicateAchievements.mockResolvedValue([]);
    db.createAchievement.mockImplementation(async (record) => ({
      achievement_id: 905,
      ...record,
    }));

    const prizeRecord = await achievementService.createAchievement({
      title: 'Smart Hackathon 2026',
      category: 'Technical',
      level: 'National',
      position: '1st Prize',
      achievement_date: '2026-09-10',
      description: 'Won 1st Prize among 80 teams',
      certificate_file_id: 'sb:certificates/students/18/CERT_905.pdf',
    }, studentA);

    expect(prizeRecord.status).toBe(STATUS.PENDING);
    expect(db.createAchievement).toHaveBeenCalled();
  });

  test('8. Migration 008 defines dedicated transactional table + RLS without touching storage.objects or achievements', () => {
    const sqlPath = path.join(__dirname, '..', 'migrations', '008_add_student_participations.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const nonCommentSql = sql.replace(/^--.*$/gm, '');

    expect(nonCommentSql).toMatch(/^\s*BEGIN;/m);
    expect(nonCommentSql).toMatch(/^\s*COMMIT;/m);
    expect(nonCommentSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.participations/i);
    expect(nonCommentSql).toMatch(/ALTER TABLE public\.participations ENABLE ROW LEVEL SECURITY/i);
    expect(nonCommentSql).not.toMatch(/storage\.objects/i);
    expect(nonCommentSql).not.toMatch(/public\.achievements/i);
    expect(nonCommentSql).not.toMatch(/DROP TABLE|TRUNCATE|DELETE FROM/i);
  });
});
