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

  // 1. New student registration
  test('1. New student registration creates auth user and inserts public.users record', async () => {
    db.getUserByEmail.mockResolvedValue(null);
    db.getUserByUsn.mockResolvedValue(null);

    supabaseAdmin.auth.signUp.mockResolvedValue({
      data: {
        user: { id: 'new-auth-id-101', identities: [{ id: 'new-auth-id-101' }] },
        session: { access_token: 'token-new-101' },
      },
      error: null,
    });

    db.createUser.mockResolvedValue({
      user_id: 101,
      auth_id: 'new-auth-id-101',
      name: 'Pooja Bhat',
      email: 'pooja.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS088',
      role: ROLES.STUDENT,
      dept_id: 1,
      year_of_study: 2,
      photo_file_id: 'https://example.com/pooja.jpg',
      is_active: true,
    });

    const payload = {
      name: 'Pooja Bhat',
      email: 'pooja.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4SU22CS088',
      dept_id: 1,
      year_of_study: 2,
      photo_url: 'https://example.com/pooja.jpg',
    };

    const result = await authService.register(payload);

    expect(db.getUserByEmail).toHaveBeenCalledWith('pooja.cs@sode-edu.in');
    expect(supabaseAdmin.auth.signUp).toHaveBeenCalledWith({
      email: 'pooja.cs@sode-edu.in',
      password: 'Password@123',
      options: {
        data: {
          name: 'Pooja Bhat',
          usn: '4SU22CS088',
          role: ROLES.STUDENT,
        },
      },
    });
    expect(db.createUser).toHaveBeenCalledTimes(1);
    expect(db.linkAuthId).not.toHaveBeenCalled();
    expect(result.is_claimed).toBe(false);
    expect(result.user.user_id).toBe(101);
  });

  // 2. Existing student with auth_id NULL
  test('2. Existing student with auth_id NULL successfully claims account without creating duplicate record', async () => {
    const preprovisionedStudent = {
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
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
      usn: '4SU22CS042',
      year_of_study: 3,
      photo_url: 'https://example.com/rohit.jpg',
    };

    const result = await authService.register(payload);

    expect(db.getUserByEmail).toHaveBeenCalledWith('rohit.cs@sode-edu.in');
    expect(supabaseAdmin.auth.signUp).toHaveBeenCalledWith({
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      options: {
        data: {
          name: 'Rohit Kamath',
          usn: '4SU22CS042',
          role: ROLES.STUDENT,
        },
      },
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
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: 'already-existing-auth-id',
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
      usn_or_emp_id: '4SU22CS042',
    });

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4SU22CS042',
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

  // 4. Incorrect USN
  test('4. Incorrect USN rejects account linking with 400', async () => {
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByUsn.mockResolvedValue(null);

    const payload = {
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      password: 'Password@123',
      usn: '4SU22CS999', // Incorrect USN
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toMatchObject({
      message: expect.stringContaining('USN does not match'),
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
      usn_or_emp_id: '4SU22CS042',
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
      usn: '4SU22CS042',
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
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
    });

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
      usn: '4SU22CS042',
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
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
    });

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
      usn: '4SU22CS042',
      photo_url: 'https://example.com/photo.jpg',
    };

    await expect(authService.register(payload)).rejects.toThrow();

    // Critical security & data integrity assertion: Orphaned auth user is cleaned up!
    expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith('orphan-auth-uuid-99');
    expect(db.createUser).not.toHaveBeenCalled();
  });

  // 8. Controller integration for registered vs claimed response message
  test('8. Controller returns 201 with informative linking message on successful claim', async () => {
    db.getUserByEmail.mockResolvedValue({
      user_id: 42,
      auth_id: null,
      name: 'Rohit Kamath',
      email: 'rohit.cs@sode-edu.in',
      usn_or_emp_id: '4SU22CS042',
      role: ROLES.STUDENT,
      is_active: true,
    });
    db.getUserByUsn.mockResolvedValue({
      user_id: 42,
    });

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
        usn: '4SU22CS042',
        photo_url: 'https://example.com/rohit.jpg',
      },
    });

    await authController.register(req, res, next);

    expect(res.statusCode).toBe(201);
    expect(res.bodyData.success).toBe(true);
    expect(res.bodyData.message).toContain('linked to institutional record');
    expect(res.bodyData.data.is_claimed).toBe(true);
  });
});
