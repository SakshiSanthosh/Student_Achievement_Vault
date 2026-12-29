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
  matchesDepartmentFilter,
  buildDepartmentOptions,
  buildAchievementYearChartData,
  filterAchievementsByCriteria,
  filterUsersByCriteria,
  sanitizeDemoDisplayText,
  sanitizeDemoCodeText,
  sanitizeDemoUserDisplay,
  sanitizeDemoPosterData,
} from './authSessionHelpers.js';
import {
  buildHydratedPosterData,
  isSeededPlaceholderPoster,
  drawPosterOnCanvas,
} from './posterRenderer.js';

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
      { achievement_id: 55, legacy_achievement_id: 'A012', achievement_year: null, achievement_date: null },
      { achievement_id: 94, achievement_year: null, achievement_date: '2026-08-19' },
    ];

    assert.equal(getAchievementYearValue(sample[0]), '2023');
    assert.equal(getAchievementYearValue(sample[4]), 'Unknown');
    assert.equal(getAchievementYearValue(sample[5]), 'Unknown');
    assert.equal(getAchievementYearValue(sample[6]), '2026');

    const options = getAchievementYearOptions(sample);
    assert.deepEqual(options, ['2026', '2025', '2024', '2023', 'Unknown']);

    assert.equal(sample.filter((a) => matchesAchievementYear(a, 'All')).length, 7);
    assert.equal(sample.filter((a) => matchesAchievementYear(a, '2025')).length, 1);
    assert.equal(sample.filter((a) => matchesAchievementYear(a, '2026')).length, 2);
    assert.equal(sample.filter((a) => matchesAchievementYear(a, 'Unknown')).length, 2);

    const chart = buildAchievementYearChartData(sample);
    assert.deepEqual(chart, [
      { year: '2023', count: 1 },
      { year: '2024', count: 1 },
      { year: '2025', count: 1 },
      { year: '2026', count: 2 },
      { year: 'Unknown', count: 2 },
    ]);
  });

  test('Multi-filters, Clear Filters, and HOD department enforcement work independently across datasets', () => {
    const departments = [
      { dept_id: 2, dept_name: 'AI-DS' },
      { dept_id: 3, dept_name: 'CSE' },
    ];
    const demoDataset = [
      { achievement_id: 94, student_dept_id: 3, student_dept: 'CSE', category: 'Sports', level: 'State', status: 'Verified', achievement_year: 2026, type: 'Team', title: 'Badminton Gold', student_name: 'Aarav Kini', student_usn: '4MW99DM001' },
      { achievement_id: 95, student_dept_id: 3, student_dept: 'CSE', category: 'Academic', level: 'National', status: 'Verified', achievement_year: 2025, type: 'Individual', title: 'IEEE Paper', student_name: 'Aarav Kini', student_usn: '4MW99DM001' },
      { achievement_id: 103, student_dept_id: 2, student_dept: 'AI-DS', category: 'Technical', level: 'National', status: 'Verified', achievement_year: 2026, type: 'Team', title: 'Smart AI Hackathon', student_name: 'Kiran Nayak', student_usn: '4MW99DM003' },
      { achievement_id: 106, student_dept_id: 2, student_dept: 'AI-DS', category: 'Cultural', level: 'College', status: 'Rejected', achievement_year: null, type: 'Individual', title: 'Photography Award', student_name: 'Kiran Nayak', student_usn: '4MW99DM003' },
    ];

    // Admin combined filters: Dept=CSE, Category=Sports, Year=2026, Status=Verified, Level=State
    const demoAdmin = { role: 'ADMIN', is_demo: true };
    const combined = filterAchievementsByCriteria(demoDataset, {
      user: demoAdmin,
      departments,
      department: 'CSE',
      category: 'Sports',
      year: '2026',
      status: 'Verified',
      level: 'State',
    });
    assert.deepEqual(combined.map((a) => a.achievement_id), [94]);

    // Clearing filters restores full scoped dataset & Unknown year matches null
    assert.equal(filterAchievementsByCriteria(demoDataset, { user: demoAdmin, departments }).length, 4);
    assert.deepEqual(
      filterAchievementsByCriteria(demoDataset, { user: demoAdmin, departments, year: 'Unknown' }).map((a) => a.achievement_id),
      [106]
    );

    // HOD remains locked strictly to own dept even if another department is passed
    const demoCseHod = { role: 'HOD', dept_id: 3, is_demo: true };
    const hodFiltered = filterAchievementsByCriteria(demoDataset, {
      user: demoCseHod,
      departments,
      department: 'AI-DS',
    });
    assert.deepEqual(hodFiltered.map((a) => a.achievement_id), [94, 95]);

    const demoUsers = [
      { user_id: 54, name: 'Aarav Kini', role: 'STUDENT', department: 'CSE', is_active: true, is_demo: true, usn_or_emp_id: '4MW99DM001' },
      { user_id: 63, name: 'Vikram Hegde', role: 'STUDENT', department: 'AI-DS', is_active: false, is_demo: true, usn_or_emp_id: '4MW99DM099' },
    ];
    assert.deepEqual(
      filterUsersByCriteria(demoUsers, { department: 'AI-DS', status: 'Inactive' }).map((u) => u.user_id),
      [63]
    );
    assert.equal(filterUsersByCriteria(demoUsers, { search: 'aarav' }).length, 1);
  });

  test('frontend display sanitizers strip DEMO_ / DEMO- / (DEMO) markers on demo entities without affecting genuine identities', () => {
    const cleanHod = sanitizeDemoUserDisplay({
      user_id: 61,
      name: 'DEMO_HOD CSE',
      usn_or_emp_id: 'DEMO-HOD-01',
      role: 'HOD',
      is_demo: true,
    });
    assert.equal(cleanHod.name, 'Dr. Prashanth Shenoy');
    assert.equal(cleanHod.usn_or_emp_id, 'SMVHOD91');
    assert.equal(cleanHod.is_demo, true);

    const cleanReal = sanitizeDemoUserDisplay({
      user_id: 18,
      name: 'Rakshitha',
      usn_or_emp_id: '4MW24AD055',
      role: 'STUDENT',
      is_demo: false,
    });
    assert.equal(cleanReal.name, 'Rakshitha');
    assert.equal(cleanReal.usn_or_emp_id, '4MW24AD055');

    const cleanPoster = sanitizeDemoPosterData({
      studentName: 'DEMO_Aarav Kini, DEMO_Diya Shetty',
      studentUsn: '4MW99DM001, 4MW99DM002',
      title: 'DEMO_VTU Badminton',
      teamName: 'DEMO_Team CSE Mavericks',
      subHeaderText: 'SMVITM, BANTAKAL (DEMO)',
    });
    assert.equal(cleanPoster.studentName, 'Aarav Kini, Diya Shetty');
    assert.equal(cleanPoster.title, 'VTU Badminton');
    assert.equal(cleanPoster.teamName, 'Team CSE Mavericks');
    assert.equal(cleanPoster.subHeaderText, 'SMVITM, BANTAKAL');
    assert.equal(sanitizeDemoDisplayText('DEMO_Event Title'), 'Event Title');
    assert.equal(sanitizeDemoCodeText('DEMO-CRD-01'), 'SMVCRD91');
  });

  test('achievement_date fallback resolves valid years without misclassifying dated records as Unknown, while department filter handles aliases & IDs', () => {
    const datedWithoutYearCol = { achievement_id: 94, achievement_year: null, achievement_date: '2026-08-19', student_dept_id: 2, student_dept: 'AI-DS' };
    const genuinelyUndated = { achievement_id: 13, achievement_year: null, achievement_date: null, student_dept_id: 2, student_dept: 'AI & DS' };

    assert.equal(getAchievementYearValue(datedWithoutYearCol), '2026');
    assert.equal(getAchievementYearValue(genuinelyUndated), 'Unknown');

    const chart = buildAchievementYearChartData([datedWithoutYearCol, genuinelyUndated]);
    assert.equal(chart.find((r) => r.year === '2026')?.count, 1);
    assert.equal(chart.find((r) => r.year === 'Unknown')?.count, 1);

    const departments = [{ dept_id: 2, dept_name: 'AI-DS' }, { dept_id: 3, dept_name: 'CSE' }];
    assert.equal(matchesDepartmentFilter(datedWithoutYearCol, 'AI-DS', departments), true);
    assert.equal(matchesDepartmentFilter(genuinelyUndated, 'AI-DS', departments), true);
    assert.equal(matchesDepartmentFilter(datedWithoutYearCol, 'CSE', departments), false);

    const opts = buildDepartmentOptions(departments, [{ student_dept_id: 9, student_dept: 'ECE' }]);
    assert.deepEqual(opts.map((d) => d.dept_name), ['AI-DS', 'CSE', 'ECE']);
  });

  test('posterRenderer hydrates seeded placeholder posters and draws all achievement, student, prize, and date details onto canvas', () => {
    const seededPoster = {
      poster_id: 5,
      achievement_id: 94,
      achievement_ids: [94, 99],
      template_id: 5,
      poster_file_id: 'sb:posters/posters/POSTER_5_1798122883424_DEMO_poster_published_cse_sports.png',
      poster_url: 'https://example.supabase.co/storage/v1/object/sign/posters/posters/POSTER_5_DEMO_poster_published_cse_sports.png',
      edit_data: {
        title: 'DEMO_CSE Sports Champions (Badminton & Table Tennis)',
        studentName: 'DEMO_CSE Sports Champions (Badminton & Table Tennis)',
      },
    };
    const primaryAch = {
      achievement_id: 94,
      title: 'VTU Inter-Collegiate Badminton Gold',
      category: 'Sports',
      level: 'State',
      position: 'First Prize',
      achievement_date: '2026-08-14',
      type: 'Team',
      team_name: 'Team CSE Mavericks',
      student_name: 'Aarav Kini',
      student_usn: '4MW99DM001',
      student_dept: 'CSE',
      event_photo_url: 'https://example.supabase.co/storage/v1/object/sign/certificates/event-photos/54/EVENT_1798122843481_DEMO_ach_1.png',
      additional_picture_urls: ['https://example.supabase.co/storage/v1/object/sign/certificates/event-photos/54/EVENT_1798122843481_DEMO_ach_1.png'],
      members: [
        { user_id: 54, name: 'Aarav Kini', usn: '4MW99DM001', department: 'CSE' },
        { user_id: 55, name: 'Diya Shetty', usn: '4MW99DM002', department: 'CSE' },
      ],
    };
    const linkedAch = {
      achievement_id: 99,
      title: 'State Table Tennis Championship Medal',
      category: 'Sports',
      level: 'State',
      position: 'First Place',
      achievement_date: '2026-08-29',
      type: 'Individual',
      student_name: 'Diya Shetty',
      student_usn: '4MW99DM002',
      student_dept: 'CSE',
    };
    const tmpl = {
      template_id: 5,
      theme: { primaryColor: '#065F46', accentColor: '#D4AF37', bgColor: '#F0FDF4', textColor: '#0F172A' },
      layout_config: { congratsText: 'CONGRATULATIONS', subHeaderText: 'SMVITM, BANTAKAL | EXCELLENCE SHOWCASE (DEMO)', photoShape: 'circle' },
    };

    assert.equal(isSeededPlaceholderPoster(seededPoster), true);
    const hydrated = buildHydratedPosterData(seededPoster, primaryAch, tmpl, [primaryAch, linkedAch]);
    assert.equal(hydrated.studentName, 'Aarav Kini, Diya Shetty');
    assert.equal(hydrated.studentUsn, '4MW99DM001, 4MW99DM002');
    assert.equal(hydrated.department, 'CSE');
    assert.equal(hydrated.position, 'First Prize, First Place');
    assert.equal(hydrated.level, 'State');
    assert.equal(hydrated.date, '2026-08-14');
    assert.equal(hydrated.primaryColor, '#065F46');
    assert.equal(hydrated.subHeaderText, 'SMVITM, BANTAKAL | EXCELLENCE SHOWCASE');
    // Seeded DEMO_ach_ stage placeholder must NOT inject an unwanted overlapping maroon/gold rectangle
    assert.equal(hydrated.photoSource, 'profile');
    assert.equal(hydrated.eventPhotoUrl, '');

    const drawnTexts = [];
    const drawnRects = [];
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: '',
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0,
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: (x, y, w, h) => drawnRects.push({ op: 'fillRect', x, y, w, h }),
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
      arc: () => {},
      rect: (x, y, w, h) => drawnRects.push({ op: 'rect', x, y, w, h }),
      roundRect: (x, y, w, h) => drawnRects.push({ op: 'roundRect', x, y, w, h }),
      fill: () => {},
      stroke: () => {},
      clip: () => {},
      save: () => {},
      restore: () => {},
      measureText: (t) => ({ width: String(t || '').length * 8 }),
      fillText: (text) => drawnTexts.push(String(text)),
    };

    drawPosterOnCanvas(mockCtx, hydrated, { loadedImg: null, loadedEventImg: null });
    assert.equal(drawnTexts.some((t) => t.includes('Aarav Kini, Diya Shetty')), true);
    assert.equal(drawnTexts.some((t) => t.includes('4MW99DM001, 4MW99DM002') && t.includes('CSE')), true);
    assert.equal(drawnTexts.some((t) => t.includes('FIRST PRIZE, FIRST PLACE')), true);
    assert.equal(drawnTexts.some((t) => t.includes('STATE')), true);
    assert.equal(drawnTexts.some((t) => t.includes('CSE Sports Champions')), true);
    assert.equal(drawnTexts.some((t) => t.includes('2026-08-14')), true);
    assert.equal(drawnTexts.some((t) => t.includes('SMVITM ACHIEVEMENT MOMENT')), false);

    // Real uploaded event photos must sit strictly below the achievement card (never overlapping Date of Event)
    const realEventAch = {
      ...primaryAch,
      event_photo_url: 'https://example.supabase.co/storage/v1/object/sign/certificates/event-photos/54/real_podium.jpg',
      additional_picture_urls: ['https://example.supabase.co/storage/v1/object/sign/certificates/event-photos/54/real_podium.jpg'],
    };
    const withRealEvent = buildHydratedPosterData(null, realEventAch, tmpl, [realEventAch]);
    assert.equal(withRealEvent.photoSource, 'both');
    drawnRects.length = 0;
    drawPosterOnCanvas(mockCtx, { ...withRealEvent, eventPhotoY: 700 }, { loadedImg: null, loadedEventImg: null });
    const cardRect = drawnRects.find((r) => r.op === 'roundRect' && r.x === 70);
    const eventRect = drawnRects.find((r) => r.op === 'roundRect' && r.y > 500 && r.x > 70 && r.w > 200);
    assert.ok(cardRect && eventRect, 'Card and real event frame should be drawn');
    assert.equal(eventRect.y >= cardRect.y + cardRect.h + 10, true);
  });
});
