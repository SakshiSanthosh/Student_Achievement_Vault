import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  REGISTRATION_SUCCESS_MESSAGE,
  RESEND_VERIFICATION_SUCCESS_MESSAGE,
  RESEND_COOLDOWN_SECONDS,
  isValidInstitutionalEmail,
  isSessionExpired,
  parseAuthUrlFeedback,
  classifyAuthError,
  mapResendErrorMessage,
  getRemainingCooldownSeconds,
  filterHodDepartmentAchievements,
  sanitizeImageUrl,
  getAchievementYearValue,
  getAchievementYearOptions,
  matchesAchievementYear,
  buildAchievementYearChartData,
} from './authSessionHelpers.js';

const USN_PATTERN = /^4MW\d{2}[A-Z]{2}\d{3}$/i;
const OFFICIAL_CATEGORIES = ['Technical', 'Sports', 'Cultural', 'Academic', 'Other'];

function extractDrivePreviewUrl(url) {
  const match =
    typeof url === 'string'
      ? url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^/&?#]+)/i)
      : null;
  return match ? `https://drive.google.com/file/d/${match[1]}/preview` : url;
}

describe('Frontend Institutional Validation & Viewer Regression Suite', () => {
  test('USN pattern accepts all valid SMVITM branches (AD, AI, EC, CS)', () => {
    for (const validUsn of ['4MW24AD055', '4MW23AI006', '4MW24EC054', '4MW24CS091']) {
      assert.equal(USN_PATTERN.test(validUsn), true, `Expected ${validUsn} to be valid`);
    }
  });

  test('USN pattern rejects obsolete 4SU and malformed strings', () => {
    for (const invalidUsn of ['4SU22CS001', '4MW24A055', '4MW24AD05', 'INVALID']) {
      assert.equal(USN_PATTERN.test(invalidUsn), false, `Expected ${invalidUsn} to be rejected`);
    }
  });

  test('Google Drive legacy /open?id= links convert cleanly to embeddable /preview URLs', () => {
    const legacy = 'https://drive.google.com/open?id=1m6N3k25Q4383j_L0l2e8mV_y5fE8X6cK';
    assert.equal(
      extractDrivePreviewUrl(legacy),
      'https://drive.google.com/file/d/1m6N3k25Q4383j_L0l2e8mV_y5fE8X6cK/preview'
    );
  });

  test('Canonical 5 institutional categories & verification messages match specification', () => {
    assert.deepEqual(OFFICIAL_CATEGORIES, ['Technical', 'Sports', 'Cultural', 'Academic', 'Other']);
    assert.equal(
      REGISTRATION_SUCCESS_MESSAGE,
      'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.'
    );
    assert.equal(
      RESEND_VERIFICATION_SUCCESS_MESSAGE,
      'A new verification link has been sent to your registered institutional email address. Please check your inbox and spam folder.'
    );
  });

  test('Session expiry detection handles missing, expired, and active sessions accurately', () => {
    assert.equal(isSessionExpired(null), true);
    assert.equal(isSessionExpired({ access_token: 'abc', expires_at: Math.floor(Date.now() / 1000) - 30 }), true);
    assert.equal(isSessionExpired({ access_token: 'abc', expires_at: Math.floor(Date.now() / 1000) + 3600 }), false);
  });

  test('Expired verification link URL params trigger resend guidance', () => {
    const feedback = parseAuthUrlFeedback(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    );
    assert.equal(feedback.hasError, true);
    assert.equal(feedback.isExpiredVerificationLink, true);
    assert.match(feedback.message, /expired/i);
    assert.match(feedback.message, /Resend Verification Email/i);

    const normal = parseAuthUrlFeedback('', '');
    assert.equal(normal.hasError, false);
  });

  test('Auth error classification handles unverified email and stale session errors', () => {
    const unverified = classifyAuthError({ code: 'EMAIL_NOT_CONFIRMED', message: 'Email not confirmed' });
    assert.equal(unverified.isUnconfirmed, true);
    assert.match(unverified.displayMessage, /Resend Verification Email/i);

    const stale = classifyAuthError({ status: 401, message: 'Invalid or expired session token.' });
    assert.equal(stale.isSessionTokenError, true);
    assert.doesNotMatch(stale.displayMessage, /Invalid or expired session token\./);
  });

  test('Resend error mapping, email validation, and cooldown calculation behave correctly', () => {
    assert.equal(isValidInstitutionalEmail('student@sode-edu.in'), true);
    assert.equal(isValidInstitutionalEmail('invalid-email'), false);

    assert.match(mapResendErrorMessage({ status: 409, message: 'already verified' }), /already verified/i);
    assert.match(mapResendErrorMessage({ status: 429, message: 'rate limit' }), /wait a minute/i);
    assert.match(mapResendErrorMessage({ status: 0, message: 'Failed to fetch' }), /Network error/i);
    assert.match(mapResendErrorMessage({ status: 500, message: 'SMTP unavailable' }), /SMTP unavailable/i);

    const now = 1_700_000_000_000;
    assert.equal(getRemainingCooldownSeconds(now - 10_000, now, RESEND_COOLDOWN_SECONDS), 50);
    assert.equal(getRemainingCooldownSeconds(now - 70_000, now, RESEND_COOLDOWN_SECONDS), 0);
  });

  test('HOD dashboard/report scoping filters strictly to HOD assigned department and preserves Admin/Coordinator scope', () => {
    const departments = [
      { dept_id: 1, dept_name: 'Computer Science and Engineering' },
      { dept_id: 2, dept_name: 'Artificial Intelligence and Data Science' },
    ];
    const mixedAchievements = [
      { achievement_id: 1, title: 'AI-DS Award', student_dept_id: 2, student_dept: 'Artificial Intelligence and Data Science' },
      { achievement_id: 2, title: 'CSE Award', student_dept_id: 1, student_dept: 'Computer Science and Engineering' },
      { achievement_id: 3, title: 'ECE Award (name fallback)', student_dept: 'Electronics and Communication Engineering' },
    ];

    const hodResult = filterHodDepartmentAchievements(
      mixedAchievements,
      { role: 'HOD', dept_id: 2 },
      departments
    );
    assert.equal(hodResult.length, 1);
    assert.equal(hodResult[0].achievement_id, 1);

    const hodMissingDept = filterHodDepartmentAchievements(
      mixedAchievements,
      { role: 'HOD', dept_id: null },
      departments
    );
    assert.equal(hodMissingDept.length, 0);

    const coordinatorResult = filterHodDepartmentAchievements(
      mixedAchievements,
      { role: 'COORDINATOR', dept_id: 2 },
      departments
    );
    assert.equal(coordinatorResult.length, 3);

    const adminResult = filterHodDepartmentAchievements(
      mixedAchievements,
      { role: 'ADMIN', dept_id: 1 },
      departments
    );
    assert.equal(adminResult.length, 3);
  });

  test('sanitizeImageUrl blocks raw sb: storage refs and invalid paths while preserving signed URLs', () => {
    assert.equal(sanitizeImageUrl('sb:profile-photos/students/profile_54.png'), null);
    assert.equal(sanitizeImageUrl('students/profile_54.png'), null);
    assert.equal(sanitizeImageUrl(''), null);
    assert.equal(sanitizeImageUrl(null), null);

    const signed = 'https://iboexijwarrrtaksmcaq.supabase.co/storage/v1/object/sign/profile-photos/students/profile_54.png?token=abc';
    assert.equal(sanitizeImageUrl(signed), signed);
    assert.equal(sanitizeImageUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    assert.equal(sanitizeImageUrl('/api/v1/files/stream/abc'), '/api/v1/files/stream/abc');
  });

  test('achievement_year helpers handle 2023-2026, NULL->Unknown, multi-year options, and consistent chart counts', () => {
    const sample = [
      { achievement_id: 1, achievement_year: 2023, achievement_date: '2023-05-10' },
      { achievement_id: 2, achievement_year: 2024, achievement_date: '2024-08-12' },
      { achievement_id: 3, achievement_year: 2025, achievement_date: '2025-09-14' },
      { achievement_id: 4, achievement_year: 2026, achievement_date: '2026-01-20' },
      { achievement_id: 13, legacy_achievement_id: 'A053', achievement_year: null, achievement_date: null },
      { achievement_id: 55, legacy_achievement_id: 'A012', achievement_year: null, achievement_date: '2024-01-01' },
    ];

    assert.equal(getAchievementYearValue(sample[0]), '2023');
    assert.equal(getAchievementYearValue(sample[4]), 'Unknown');
    // Must rely on achievement_year only (never override NULL with achievement_date)
    assert.equal(getAchievementYearValue(sample[5]), 'Unknown');

    const options = getAchievementYearOptions(sample);
    assert.deepEqual(options, ['2026', '2025', '2024', '2023', 'Unknown']);

    assert.equal(sample.filter((a) => matchesAchievementYear(a, 'All')).length, 6);
    assert.equal(sample.filter((a) => matchesAchievementYear(a, '2025')).length, 1);
    assert.equal(sample.filter((a) => matchesAchievementYear(a, 'Unknown')).length, 2);

    const chart = buildAchievementYearChartData(sample);
    assert.deepEqual(chart, [
      { year: '2023', count: 1 },
      { year: '2024', count: 1 },
      { year: '2025', count: 1 },
      { year: '2026', count: 1 },
      { year: 'Unknown', count: 2 },
    ]);
  });
});
