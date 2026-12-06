'use strict';

const authService = require('../src/services/authService');
const authController = require('../src/controllers/authController');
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
        admin: {
          deleteUser: jest.fn(),
          updateUserById: jest.fn(),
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

  // 1. Non-existent USN rejected
  test('1. Non-existent USN is rejected with 404 error', async () => {
    db.getUserByEmail.mockResolvedValue(null);
    db.getUserByUsn.mockResolvedValue(null);

    const payload = {
      name: 'Unregistered Student',
      email: 'unregistered@sode-edu.in',
      password: 'Password@123',
      usn: '4MW24AD999',
      dept_id: 1,
      year_of_study: 1,
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('USN not found in registered student records'),
      statusCode: 404,
    });

    expect(supabaseAdmin.auth.signUp).not.toHaveBeenCalled();
    expect(db.createUser).not.toHaveBeenCalled();
    expect(db.linkAuthId).not.toHaveBeenCalled();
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
    '9. Accepts valid institutional USN format for branch %s',
    async (usn) => {
      db.getUserByEmail.mockResolvedValue(null);
      db.getUserByUsn.mockResolvedValue(null);

      await expect(
        authService.register({
          name: 'Student Test',
          email: `${usn.toLowerCase()}@sode-edu.in`,
          password: 'Password@123',
          usn,
          photo_url: 'https://example.com/photo.jpg',
        })
      ).rejects.toMatchObject({
        statusCode: 404, // Passes format check, reaches institutional roster lookup
      });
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
