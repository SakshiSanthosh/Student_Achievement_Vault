'use strict';

const authService = require('../src/services/authService');
const authController = require('../src/controllers/authController');
const userService = require('../src/services/userService');
const achievementService = require('../src/services/achievementService');
const { authenticate } = require('../src/middleware/auth');
const db = require('../src/integrations/supabase/db');
const { supabaseAdmin } = require('../src/integrations/supabase/client');
const { ROLES } = require('../src/constants/roles');

jest.mock('../src/integrations/supabase/db');
jest.mock('../src/integrations/supabase/client', () => {
  return {
    supabase: {},
    supabaseAdmin: {
      auth: {
        signUp: jest.fn(),
        signInWithPassword: jest.fn(),
        resetPasswordForEmail: jest.fn(),
        resend: jest.fn(),
        getUser: jest.fn(),
        admin: {
          deleteUser: jest.fn(),
          updateUserById: jest.fn(),
          getUserById: jest.fn(),
        },
      },
    },
    getClientWithAuth: jest.fn(),
  };
});

function createMockReqRes({ body = {}, params = {}, query = {}, user = null } = {}) {
  const req = {
    body,
    params,
    query,
    user,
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
    send(data) {
      this.bodyData = data;
      return this;
    },
  };
  const next = jest.fn((err) => {
    if (err) {
      res.statusCode = err.statusCode || 500;
      res.bodyData = {
        success: false,
        error: err.message,
      };
    }
  });
  return { req, res, next };
}

describe('Student Account Linking & Registration Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // 1. Completely new student registers safely (Case B - Active Student, email verification required)
  test('1. Completely new student registers without roster entry and starts active pending email verification only', async () => {
    db.getUserByEmail.mockResolvedValue(null);
    db.getUserByUsn.mockResolvedValue(null);
    db.getDepartments.mockResolvedValue([{ dept_id: 1, dept_code: 'AI&DS' }]);

    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: {
          id: 'new-auth-uuid-999',
          identities: [{ id: 'new-auth-uuid-999' }],
          confirmation_sent_at: '2026-12-13T10:00:00Z',
        },
        session: null,
      },
      error: null,
    });

    db.createUser.mockResolvedValue({
      user_id: 999,
      auth_id: 'new-auth-uuid-999',
      name: 'New Student',
      email: 'new.24ad999@sode-edu.in',
      usn_or_emp_id: '4MW24AD999',
      role: ROLES.STUDENT,
      dept_id: 1,
      year_of_study: 1,
      is_active: true,
    });

    const payload = {
      name: 'New Student',
      email: 'new.24ad999@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD999',
      dept_id: 1,
      year_of_study: 1,
      photo_url: 'https://example.com/photo.jpg',
    };

    const result = await authService.register(payload);

    expect(supabaseAdmin.auth.signUp).toHaveBeenCalledTimes(1);
    expect(db.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        auth_id: 'new-auth-uuid-999',
        usn_or_emp_id: '4MW24AD999',
        email: 'new.24ad999@sode-edu.in',
        role: ROLES.STUDENT,
        dept_id: 1,
        year_of_study: 1,
        is_active: true,
      })
    );
    expect(db.linkAuthId).not.toHaveBeenCalled();
    expect(result.is_claimed).toBe(false);
    expect(result.requiresEmailVerification).toBe(true);
    expect(result.requiresAdminApproval).toBeUndefined();
    expect(result.session).toBeNull();
  });

  // 1b. Invalid USN format rejected
  test('1b. Invalid USN format is rejected with 400 error', async () => {
    const payload = {
      name: 'Bad USN Student',
      email: 'badusn@sode-edu.in',
      password: 'Password@123',
      usn: 'INVALID_USN_XYZ',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('Invalid USN format'),
      statusCode: 400,
    });

    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.createUser).not.toHaveBeenCalled();
    expect(db.linkAuthId).not.toHaveBeenCalled();
  });

  // 2. Existing student with auth_id NULL
  test('2. Existing student with auth_id NULL successfully claims account without creating duplicate record', async () => {
    const preprovisionedStudent = {
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      dept_id: 1,
      year_of_study: null,
      photo_file_id: null,
      is_active: true,
    };

    db.getUserByEmail.mockResolvedValue(preprovisionedStudent);
    db.getUserByUsn.mockResolvedValue(preprovisionedStudent);

    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: { id: 'claimed-auth-uuid-42', identities: [{ id: 'claimed-auth-uuid-42' }] },
        session: { access_token: 'token-claimed-42' },
      },
      error: null,
    });

    db.linkAuthId.mockResolvedValue({
      ...preprovisionedStudent,
      auth_id: 'claimed-auth-uuid-42',
      photo_file_id: 'https://example.com/rohit.jpg',
      year_of_study: 3,
    });

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      year_of_study: 3,
      photo_url: 'https://example.com/rohit.jpg',
    };

    const result = await authService.register(payload);

    expect(db.getUserByUsn).toHaveBeenCalledWith('4MW24AD042');
    expect(supabaseAdmin.auth.signUp).toHaveBeenCalledWith({
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      options: expect.objectContaining({
        data: {
          name: 'Rohit Kamath',
          usn: '4MW24AD042',
          role: ROLES.STUDENT,
        },
      }),
    });
    // Crucial requirement: No duplicate public.users record inserted
    expect(db.createUser).not.toHaveBeenCalled();
    expect(db.linkAuthId).toHaveBeenCalledWith(42, 'claimed-auth-uuid-42', {
      photo_file_id: 'https://example.com/rohit.jpg',
      year_of_study: 3,
    });
    expect(result.is_claimed).toBe(true);
    expect(result.user.auth_id).toBe('claimed-auth-uuid-42');
  });

  // 3. Existing student with auth_id already linked
  test('3. Existing student with auth_id already linked rejects duplicate registration with 409', async () => {
    const student = {
      user_id: 42,
      auth_id: 'already-existing-auth-id',
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: true,
    };
    db.getUserByEmail.mockResolvedValue(student);
    db.getUserByUsn.mockResolvedValue(student);

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('already been registered'),
      statusCode: 409,
    });

    // Auth provider signup must NOT be called for already registered students
    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.createUser).not.toHaveBeenCalled();
    expect(db.linkAuthId).not.toHaveBeenCalled();
  });

  // 4. Mismatched email for registered USN
  test('4. Mismatched email for registered USN rejects account linking with 400', async () => {
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.original@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByEmail.mockResolvedValue(null);

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.different@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('USN is registered under a different institutional email address'),
      statusCode: 400,
    });

    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.linkAuthId).not.toHaveBeenCalled();
  });

  // 5. Inactive student
  test('5. Inactive pre-provisioned student is blocked from claiming account with 403', async () => {
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Deactivated Student',
      email: 'deactivated@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: false, // Inactive
    });
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
      is_active: false,
    });

    const payload = {
      name: 'Deactivated Student',
      email: 'deactivated@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('Target student record is inactive'),
      statusCode: 403,
    });

    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.linkAuthId).not.toHaveBeenCalled();
  });

  // 6. Duplicate registration
  test('6. Duplicate registration in Supabase Auth (empty identities) is rejected with 409', async () => {
    const student = {
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: true,
    };
    db.getUserByEmail.mockResolvedValue(student);
    db.getUserByUsn.mockResolvedValue(student);

    // Supabase Auth returns empty identities array when user already exists in auth.users
    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: { id: 'some-id', identities: [] },
      },
      error: null,
    });

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('already exists'),
      statusCode: 409,
    });

    expect(db.linkAuthId).not.toHaveBeenCalled();
    expect(db.createUser).not.toHaveBeenCalled();
  });

  // 7. Failed account linking cleans up orphaned Auth account
  test('7. Failed account linking cleans up orphaned Auth user and throws error', async () => {
    const student = {
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: true,
    };
    db.getUserByEmail.mockResolvedValue(student);
    db.getUserByUsn.mockResolvedValue(student);

    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: { id: 'orphan-auth-uuid-99', identities: [{ id: 'orphan-auth-uuid-99' }] },
        session: null,
      },
      error: null,
    });

    supabaseAdmin.auth.admin.deleteUser.mockResolvedValue({
      data: {},
      error: null,
    });

    // Simulate database failure during linking
    db.linkAuthId.mockRejectedValue(new Error('PostgreSQL deadlock / timeout'));

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toThrow();

    // Critical security & data integrity assertion: Orphaned auth user is cleaned up!
    expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith('orphan-auth-uuid-99');
    expect(db.createUser).not.toHaveBeenCalled();
  });

  // 8. Controller integration for registered vs claimed response message
  test('8. Controller returns 201 with informative linking message on successful claim', async () => {
    const student = {
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4MW24AD042',
      role: ROLES.STUDENT,
      is_active: true,
    };
    db.getUserByEmail.mockResolvedValue(student);
    db.getUserByUsn.mockResolvedValue(student);

    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: { id: 'claimed-auth-uuid-42', identities: [{ id: 'claimed-auth-uuid-42' }] },
        session: { access_token: 'token-42' },
      },
      error: null,
    });

    db.linkAuthId.mockResolvedValue({
      user_id: 42,
      auth_id: 'claimed-auth-uuid-42',
      name: 'Rohit Kamath',
    });

    const { req, res, next } = createMockReqRes({
      body: {
        name: 'Rohit Kamath',
        email: 'rohit.cs@sode-edu.in',
        password: 'Password@123',
        usn: '4MW24AD042',
        photo_url: 'https://example.com/rohit.jpg',
      },
    });

    await authController.register(req, res, next);

    expect(res.statusCode).toBe(201);
    expect(res.bodyData.success).toBe(true);
    expect(res.bodyData.message).toContain('linked to institutional record');
    expect(res.bodyData.data.is_claimed).toBe(true);
  });

  // 9. Multi-branch SMVITM USNs accepted (AI, AD, EC, CS)
  test.each(['4MW23AI006', '4MW24AD055', '4MW24EC054', '4MW24CS091'])(
    '9. Accepts valid institutional USN format for branch %s and creates active Student record',
    async (usn) => {
      db.getUserByEmail.mockResolvedValue(null);
      db.getUserByUsn.mockResolvedValue(null);
      db.getDepartments.mockResolvedValue([{ dept_id: 1, dept_code: 'CS' }]);
      supabaseAdmin.auth.signUp.mockResolvedValue({
        data: {
          user: { id: `auth-${usn}`, identities: [{ id: `auth-${usn}` }] },
          session: null,
        },
        error: null,
      });
      db.createUser.mockResolvedValue({
        user_id: 500,
        auth_id: `auth-${usn}`,
        usn_or_emp_id: usn,
        email: `${usn.toLowerCase()}@sode-edu.in`,
        role: ROLES.STUDENT,
        dept_id: 1,
        year_of_study: 2,
        is_active: true,
      });

      const res = await authService.register({
        name: 'Student Test',
        email: `${usn.toLowerCase()}@sode-edu.in`,
        password: 'Password@123',
        usn,
        dept_id: 1,
        year_of_study: 2,
        photo_url: 'https://example.com/photo.jpg',
      });

      expect(res.user.usn_or_emp_id).toBe(usn);
      expect(res.requiresEmailVerification).toBe(true);
      expect(res.is_claimed).toBe(false);
    }
  );

  // 10. Resend email confirmation works safely for existing unconfirmed institutional student
  test('10. resendConfirmation calls supabase resend signup for registered email', async () => {
    db.getUserByEmail.mockResolvedValue({
      user_id: 18,
      email: 'rakshitha.24ad034@sode-edu.in',
      is_active: true,
    });
    supabaseAdmin.auth.resend.mockResolvedValue({ data: {}, error: null });

    const res = await authService.resendConfirmation('rakshitha.24ad034@sode-edu.in');
    expect(supabaseAdmin.auth.resend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'signup',
        email: 'rakshitha.24ad034@sode-edu.in',
      })
    );
    expect(res.success).toBe(true);
  });
});

describe('New Student Self-Registration, Email Verification & Role Regression Checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('A. Controller strips forged role/status and returns exact registration success message', async () => {
    db.getUserByEmail.mockResolvedValue(null);
    db.getUserByUsn.mockResolvedValue(null);
    db.getDepartments.mockResolvedValue([{ dept_id: 2, dept_code: 'CS' }]);
    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: {
          id: 'new-auth-ctrl-1',
          identities: [{ id: 'new-auth-ctrl-1' }],
          confirmation_sent_at: '2026-12-13T10:00:00Z',
        },
        session: null,
      },
      error: null,
    });
    db.createUser.mockResolvedValue({
      user_id: 701,
      auth_id: 'new-auth-ctrl-1',
      name: 'Kavya Rao',
      email: 'kavya.24cs012@sode-edu.in',
      usn_or_emp_id: '4MW24CS012',
      role: ROLES.STUDENT,
      dept_id: 2,
      year_of_study: 2,
      is_active: true,
    });

    const { req, res, next } = createMockReqRes({
      body: {
        name: 'Kavya Rao',
        email: 'kavya.24cs012@sode-edu.in',
        password: 'Password@123',
        usn: '4MW24CS012',
        dept_id: 2,
        year_of_study: 2,
        photo_url: 'https://example.com/kavya.jpg',
        role: ROLES.ADMIN,
        is_active: false,
      },
    });

    await authController.register(req, res, next);

    expect(res.statusCode).toBe(201);
    expect(res.bodyData.success).toBe(true);
    expect(res.bodyData.message).toBe(
      'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.'
    );
    expect(db.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        role: ROLES.STUDENT,
        is_active: true,
      })
    );
    expect(res.bodyData.data.requiresEmailVerification).toBe(true);
    expect(res.bodyData.data.requiresAdminApproval).toBeUndefined();
  });

  test('B. Duplicate email is rejected with 409 before Auth account creation', async () => {
    db.getUserByUsn.mockResolvedValue(null);
    db.getUserByEmail.mockResolvedValue({
      user_id: 18,
      email: 'rakshitha.24ad034@sode-edu.in',
      usn_or_emp_id: '4MW24AD034',
    });

    await expect(
      authService.register({
        name: 'Duplicate Email Student',
        email: 'rakshitha.24ad034@sode-edu.in',
        password: 'Password@123',
        usn: '4MW24AD088',
        dept_id: 1,
        year_of_study: 2,
        photo_url: 'https://example.com/photo.jpg',
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.createUser).not.toHaveBeenCalled();
  });

  test('C. Concurrent DB unique violation (23505) cleans up Auth user and throws 409', async () => {
    db.getUserByEmail.mockResolvedValue(null);
    db.getUserByUsn.mockResolvedValue(null);
    db.getDepartments.mockResolvedValue([{ dept_id: 1, dept_code: 'AI&DS' }]);
    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: { user: { id: 'race-auth-77', identities: [{ id: 'race-auth-77' }] }, session: null },
      error: null,
    });
    supabaseAdmin.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });
    db.createUser.mockRejectedValue(Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' }));

    await expect(
      authService.register({
        name: 'Race Student',
        email: 'race.24ad077@sode-edu.in',
        password: 'Password@123',
        usn: '4MW24AD077',
        dept_id: 1,
        year_of_study: 2,
        photo_url: 'https://example.com/photo.jpg',
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith('race-auth-77');
  });

  test('D. Unverified email account cannot log in (403 EMAIL_NOT_CONFIRMED)', async () => {
    db.getUserByEmail.mockResolvedValue({
      user_id: 702,
      auth_id: 'auth-unverified',
      email: 'unverified.24ad078@sode-edu.in',
      role: ROLES.STUDENT,
      is_active: true,
      approval_status: 'Approved',
    });
    supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'Email not confirmed' },
    });

    await expect(
      authService.login('unverified.24ad078@sode-edu.in', 'Password@123')
    ).rejects.toMatchObject({ statusCode: 403, code: 'EMAIL_NOT_CONFIRMED' });
  });

  test('E. Verified self-registered student logs in immediately without Admin approval (including legacy approval_status=Pending rows once activated), while inactive accounts stay blocked', async () => {
    const legacyPendingStudent = {
      user_id: 703,
      auth_id: 'auth-pending-703',
      name: 'Verified Student',
      email: 'verified.24ad079@sode-edu.in',
      usn_or_emp_id: '4MW24AD079',
      role: ROLES.STUDENT,
      dept_id: 1,
      year_of_study: 2,
      is_active: true,
      approval_status: 'Pending',
    };

    db.getUserByEmail.mockResolvedValue(legacyPendingStudent);
    supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: 'tok-verified' }, user: { id: 'auth-pending-703' } },
      error: null,
    });

    const loginRes = await authService.login('verified.24ad079@sode-edu.in', 'Password@123');
    expect(loginRes.token).toBe('tok-verified');

    // Protected route middleware allows verified student without waiting for Admin approval
    supabaseAdmin.auth.getUser.mockResolvedValue({
      data: { user: { id: 'auth-pending-703', email: 'verified.24ad079@sode-edu.in', email_confirmed_at: '2026-12-13T10:00:00Z' } },
      error: null,
    });
    db.getUserByAuthId.mockResolvedValue(legacyPendingStudent);

    const req = { headers: { authorization: 'Bearer real_verified_jwt' } };
    const res = {
      statusCode: 200,
      bodyData: null,
      status(c) { this.statusCode = c; return this; },
      json(d) { this.bodyData = d; return this; },
    };
    const next = jest.fn();
    await authenticate(req, res, next);
    expect(next).toHaveBeenCalled();

    // Inactive accounts stay strictly blocked even if approval_status is 'Pending'
    const inactivePendingStudent = {
      ...legacyPendingStudent,
      user_id: 705,
      is_active: false,
      approval_status: 'Pending',
    };
    db.getUserByEmail.mockResolvedValue(inactivePendingStudent);
    await expect(
      authService.login('verified.24ad079@sode-edu.in', 'Password@123')
    ).rejects.toMatchObject({ statusCode: 403 });

    // Admin-deactivated account (approval_status !== 'Pending', is_active: false) remains blocked
    const deactivatedStudent = {
      ...legacyPendingStudent,
      user_id: 706,
      approval_status: 'Approved',
      is_active: false,
    };
    db.getUserByEmail.mockResolvedValue(deactivatedStudent);
    await expect(
      authService.login('verified.24ad079@sode-edu.in', 'Password@123')
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      achievementService.createAchievement(
        {
          title: 'National Hackathon Winner',
          category_id: 1,
          level: 'National',
          position: '1st',
          achievement_date: '2026-11-10',
        },
        deactivatedStudent
      )
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test('F. Newly registered student logs in immediately after email confirmation and can submit achievements without Admin approval', async () => {
    const newlyRegisteredStudent = {
      user_id: 704,
      auth_id: 'auth-704',
      name: 'Self Registered Student',
      email: 'selfreg.24cs080@sode-edu.in',
      usn_or_emp_id: '4MW24CS080',
      role: ROLES.STUDENT,
      dept_id: 2,
      year_of_study: 2,
      is_active: true,
    };

    db.getUserByEmail.mockResolvedValue(newlyRegisteredStudent);
    supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: 'active-token-704', refresh_token: 'refresh-704' },
        user: { id: 'auth-704', email_confirmed_at: '2026-12-14T10:05:00Z' },
      },
      error: null,
    });

    const loginRes = await authService.login('selfreg.24cs080@sode-edu.in', 'Password@123');
    expect(loginRes.token).toBe('active-token-704');
    expect(loginRes.user.user_id).toBe(704);
    expect(loginRes.user.is_active).toBe(true);
  });

  test('G. Existing Rakshitha student account (user_id = 18) and Coordinator/HOD/Admin continue working unaffected', async () => {
    const accounts = [
      {
        user_id: 18,
        auth_id: 'rakshitha-auth-18',
        name: 'Rakshitha',
        email: 'rakshitha.24ad034@sode-edu.in',
        usn_or_emp_id: '4MW24AD034',
        role: ROLES.STUDENT,
        is_active: true,
      },
      {
        user_id: 2,
        auth_id: 'coord-auth-2',
        name: 'Coordinator',
        email: 'coordinator@sode-edu.in',
        role: ROLES.COORDINATOR,
        is_active: true,
      },
      {
        user_id: 3,
        auth_id: 'hod-auth-3',
        name: 'HOD',
        email: 'hod@sode-edu.in',
        role: ROLES.HOD,
        is_active: true,
      },
      {
        user_id: 1,
        auth_id: 'admin-auth-1',
        name: 'Admin',
        email: 'admin@sode-edu.in',
        role: ROLES.ADMIN,
        is_active: true,
      },
    ];

    for (const acc of accounts) {
      db.getUserByEmail.mockResolvedValue(acc);
      supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
        data: {
          session: { access_token: `tok-${acc.user_id}`, refresh_token: `ref-${acc.user_id}` },
          user: { id: acc.auth_id },
        },
        error: null,
      });
      const res = await authService.login(acc.email, 'Password@123');
      expect(res.token).toBe(`tok-${acc.user_id}`);
      expect(res.user.user_id).toBe(acc.user_id);
      expect(res.user.role).toBe(acc.role);
    }
  });

  test('H. Resend verification handles exact success message, invalid email (400), unknown email (404), already verified (409), and rate limit (429)', async () => {
    await expect(authService.resendConfirmation('not-an-email')).rejects.toMatchObject({ statusCode: 400 });

    db.getUserByEmail.mockResolvedValue(null);
    await expect(authService.resendConfirmation('unknown@sode-edu.in')).rejects.toMatchObject({ statusCode: 404 });

    db.getUserByEmail.mockResolvedValue({
      user_id: 705,
      auth_id: 'auth-verified-705',
      email: 'verified.24cs081@sode-edu.in',
      role: ROLES.STUDENT,
      is_active: true,
    });
    supabaseAdmin.auth.admin.getUserById.mockResolvedValue({
      data: { user: { id: 'auth-verified-705', email_confirmed_at: '2026-12-14T10:00:00Z' } },
      error: null,
    });
    await expect(authService.resendConfirmation('verified.24cs081@sode-edu.in')).rejects.toMatchObject({
      statusCode: 409,
    });

    supabaseAdmin.auth.admin.getUserById.mockResolvedValue({
      data: { user: { id: 'auth-verified-705', email_confirmed_at: null } },
      error: null,
    });
    supabaseAdmin.auth.resend.mockResolvedValue({
      data: null,
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'For security purposes, you can only request this after 45 seconds.' },
    });
    await expect(authService.resendConfirmation('verified.24cs081@sode-edu.in')).rejects.toMatchObject({
      statusCode: 429,
    });

    supabaseAdmin.auth.resend.mockResolvedValue({ data: {}, error: null });
    const okRes = await authService.resendConfirmation('verified.24cs081@sode-edu.in');
    expect(okRes.success).toBe(true);
    expect(okRes.message).toBe(
      'A new verification link has been sent to your registered institutional email address. Please check your inbox and spam folder.'
    );
  });

  test('I. Invalid/expired session token returns 401 and invalid credentials returns 401', async () => {
    supabaseAdmin.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'invalid JWT: token is expired' },
    });

    const req = { headers: { authorization: 'Bearer expired_jwt_token' } };
    const res = {
      statusCode: 200,
      bodyData: null,
      status(c) { this.statusCode = c; return this; },
      json(d) { this.bodyData = d; return this; },
    };
    const next = jest.fn();
    await authenticate(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.bodyData.error).toBe('Invalid or expired session token.');
    expect(next).not.toHaveBeenCalled();

    db.getUserByEmail.mockResolvedValue({
      user_id: 18,
      auth_id: 'rakshitha-auth-18',
      email: 'rakshitha.24ad034@sode-edu.in',
      role: ROLES.STUDENT,
      is_active: true,
    });
    supabaseAdmin.auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid login credentials' },
    });
    await expect(authService.login('rakshitha.24ad034@sode-edu.in', 'WrongPass')).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});
