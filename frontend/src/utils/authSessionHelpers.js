export const REGISTRATION_SUCCESS_MESSAGE =
  'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.';

export const RESEND_VERIFICATION_SUCCESS_MESSAGE =
  'A new verification link has been sent to your registered institutional email address. Please check your inbox and spam folder.';

export const RESEND_COOLDOWN_SECONDS = 60;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidInstitutionalEmail(email) {
  return EMAIL_REGEX.test(String(email || '').trim());
}

/**
 * Checks whether a Supabase session object is missing or past its expiration window.
 */
export function isSessionExpired(session, leewayMs = 15000) {
  if (!session || !session.access_token) return true;
  if (!session.expires_at) return false;
  const expiresAtMs = Number(session.expires_at) * 1000;
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs <= Date.now() + leewayMs;
}

/**
 * Parses Supabase auth error query/hash parameters returned to callback or login URLs.
 */
export function parseAuthUrlFeedback(search = '', hash = '') {
  const searchParams = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const hashParams = new URLSearchParams(String(hash || '').replace(/^#/, ''));

  const error = searchParams.get('error') || hashParams.get('error') || '';
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code') || '';
  const errorDescription =
    searchParams.get('error_description') || hashParams.get('error_description') || '';
  const expiredFlag = searchParams.get('verification') === 'expired';

  const combined = `${error} ${errorCode} ${errorDescription}`.toLowerCase();
  const isExpiredVerificationLink =
    expiredFlag ||
    errorCode.toLowerCase() === 'otp_expired' ||
    /otp_expired|link is invalid or has expired|token.*expired|expired.*link/i.test(combined);

  const hasAuthError = Boolean(error || errorCode || errorDescription || expiredFlag);
  if (!hasAuthError) {
    return {
      hasError: false,
      isExpiredVerificationLink: false,
      message: '',
    };
  }

  if (isExpiredVerificationLink) {
    return {
      hasError: true,
      isExpiredVerificationLink: true,
      message:
        'Your verification link has expired or is invalid. Enter your registered institutional email below and click Resend Verification Email.',
    };
  }

  return {
    hasError: true,
    isExpiredVerificationLink: false,
    message: errorDescription || 'Email verification could not be completed. You can request a new verification link below.',
  };
}

/**
 * Normalizes auth login/session errors into UI states without retaining raw stale-token errors.
 */
export function classifyAuthError(err) {
  const rawMessage = String(err?.message || '');
  const code = String(err?.code || err?.data?.code || '');
  const status = Number(err?.status || err?.statusCode || 0);

  const isUnconfirmed =
    code === 'EMAIL_NOT_CONFIRMED' ||
    /email not confirmed|not verified|confirm your email|verification link.*expired|otp_expired/i.test(rawMessage);

  const isSessionTokenError =
    status === 401 && /invalid or expired session token|token validation failed/i.test(rawMessage);

  let displayMessage = rawMessage || 'Authentication failed. Please verify your credentials.';
  if (isSessionTokenError) {
    displayMessage = 'Your previous session expired and has been cleared. Please sign in again.';
  } else if (isUnconfirmed) {
    displayMessage =
      'Your institutional email is not verified yet or your verification link has expired. Please check your inbox/spam folder or click Resend Verification Email below.';
  }

  return {
    isUnconfirmed,
    isSessionTokenError,
    displayMessage,
  };
}

/**
 * Translates backend or network errors from /auth/resend-confirmation into clear user feedback.
 */
export function mapResendErrorMessage(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').trim();

  if (status === 0 || /failed to fetch|network|unable to connect/i.test(msg)) {
    return 'Network error while contacting the SAV server. Please check your connection and try again.';
  }
  if (status === 409 || /already verified|already confirmed/i.test(msg)) {
    return 'This email address is already verified. Please sign in with your password.';
  }
  if (status === 429 || /rate limit|too many requests|only request this after/i.test(msg)) {
    return 'Too many verification requests sent recently. Please wait a minute before trying again.';
  }
  if (status >= 500) {
    return msg || 'Server error while sending verification email. Please try again shortly.';
  }
  return msg || 'Unable to resend verification email. Please verify your registered institutional email.';
}

/**
 * Returns remaining resend cooldown seconds (0 when ready).
 */
export function getRemainingCooldownSeconds(
  lastSentAtMs,
  nowMs = Date.now(),
  cooldownSeconds = RESEND_COOLDOWN_SECONDS
) {
  if (!lastSentAtMs || lastSentAtMs <= 0) return 0;
  const elapsedSec = Math.floor((nowMs - lastSentAtMs) / 1000);
  return Math.max(0, cooldownSeconds - elapsedSec);
}

/**
 * Defensive UI-side scoping for HOD views: ensures only achievements belonging
 * to the HOD's assigned department are rendered (leaves Admin/Coordinator untouched).
 */
export function filterHodDepartmentAchievements(achievements, user, departments = []) {
  const list = Array.isArray(achievements) ? achievements : [];
  if (!user || String(user.role || '').toUpperCase() !== 'HOD') {
    return list;
  }
  if (!user.dept_id) {
    return [];
  }

  const targetDeptId = Number(user.dept_id);
  const matchedDept = (Array.isArray(departments) ? departments : []).find(
    (d) => Number(d.dept_id) === targetDeptId
  );
  const targetDeptName = matchedDept?.dept_name || user.department || '';

  return list.filter((ach) => {
    if (ach.student_dept_id != null || ach.dept_id != null) {
      return Number(ach.student_dept_id ?? ach.dept_id) === targetDeptId;
    }
    if (targetDeptName && ach.student_dept) {
      return ach.student_dept === targetDeptName;
    }
    return false;
  });
}

/**
 * Ensures raw internal storage references (`sb:...`) are never passed directly to <img> tags.
 */
export function sanitizeImageUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('sb:')) {
    return null;
  }
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return null;
}

export const DEFAULT_ACHIEVEMENT_YEARS = ['2026', '2025', '2024', '2023'];

export function normalizeDepartmentKey(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Resolves a record's department against an optional filter (department name or ID).
 */
export function matchesDepartmentFilter(achievement, selectedDept, departments = []) {
  if (!selectedDept || selectedDept === 'All') return true;
  if (!achievement) return false;

  const targetRaw = String(selectedDept).trim();
  const targetKey = normalizeDepartmentKey(targetRaw);
  const deptList = Array.isArray(departments) ? departments : [];
  const matchedDept = deptList.find(
    (d) =>
      String(d.dept_id) === targetRaw ||
      normalizeDepartmentKey(d.dept_name) === targetKey
  );

  const recordDeptId = achievement.student_dept_id ?? achievement.dept_id;
  if (recordDeptId != null && matchedDept && Number(recordDeptId) === Number(matchedDept.dept_id)) {
    return true;
  }

  const recordDeptName = achievement.student_dept || achievement.department || '';
  if (!recordDeptName) return false;
  if (recordDeptName === targetRaw) return true;
  return Boolean(targetKey && normalizeDepartmentKey(recordDeptName) === targetKey);
}

/**
 * Builds consistent department dropdown options from API departments and loaded achievements.
 */
export function buildDepartmentOptions(departments = [], achievements = []) {
  const seen = new Set();
  const options = [];
  for (const d of Array.isArray(departments) ? departments : []) {
    const name = String(d?.dept_name || d?.department || '').trim();
    const key = normalizeDepartmentKey(name);
    if (name && !seen.has(key)) {
      seen.add(key);
      options.push({ dept_id: d.dept_id ?? name, dept_name: name });
    }
  }
  for (const a of Array.isArray(achievements) ? achievements : []) {
    const name = String(a?.student_dept || a?.department || '').trim();
    const key = normalizeDepartmentKey(name);
    if (name && !seen.has(key)) {
      seen.add(key);
      options.push({ dept_id: a.student_dept_id ?? a.dept_id ?? name, dept_name: name });
    }
  }
  return options;
}

/**
 * Parses a valid 4-digit year (2000-2100) from an ISO or standard date string, or returns null.
 */
function parseYearFromDateValue(dateValue) {
  if (!dateValue) return null;
  const str = String(dateValue).trim();
  const leading = str.match(/^(\d{4})(?:-\d{2}-\d{2}|T|$)/);
  if (leading) {
    const yr = Number(leading[1]);
    return yr >= 2000 && yr <= 2100 ? String(yr) : null;
  }
  const ddmmyyyy = str.match(/^\d{2}[/-]\d{2}[/-](\d{4})$/);
  if (ddmmyyyy) {
    const yr = Number(ddmmyyyy[1]);
    return yr >= 2000 && yr <= 2100 ? String(yr) : null;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  const utcYr = parsed.getUTCFullYear();
  return Number.isInteger(utcYr) && utcYr >= 2000 && utcYr <= 2100 ? String(utcYr) : null;
}

/**
 * Returns the achievement's year (`achievement_year`, or valid year from `achievement_date`) or `'Unknown'` when genuinely missing.
 */
export function getAchievementYearValue(achievement) {
  if (!achievement) return 'Unknown';
  const raw = achievement.achievement_year;
  if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
    const text = String(raw).trim();
    if (!/^(unknown|null)$/i.test(text)) {
      const num = Number(text);
      if (Number.isInteger(num) && num >= 2000 && num <= 2100) {
        return String(num);
      }
      return text;
    }
  }
  return parseYearFromDateValue(achievement.achievement_date) || 'Unknown';
}

/**
 * Builds ordered achievement-year filter options: 2026, 2025, 2024, 2023 (plus any other numeric years), then Unknown.
 */
export function getAchievementYearOptions(achievements = []) {
  const numericYears = new Set(DEFAULT_ACHIEVEMENT_YEARS);
  for (const a of Array.isArray(achievements) ? achievements : []) {
    const val = getAchievementYearValue(a);
    if (val !== 'Unknown' && /^\d{4}$/.test(val)) {
      numericYears.add(val);
    }
  }
  const sortedNumeric = Array.from(numericYears).sort((a, b) => Number(b) - Number(a));
  return [...sortedNumeric, 'Unknown'];
}

export function matchesAchievementYear(achievement, selectedYear) {
  if (!selectedYear || selectedYear === 'All') return true;
  return getAchievementYearValue(achievement) === String(selectedYear);
}

/**
 * Aggregates achievement counts by `achievement_year` (`2023`, `2024`, `2025`, `2026`, `Unknown`).
 */
export function buildAchievementYearChartData(achievements = []) {
  const baseOrder = ['2023', '2024', '2025', '2026'];
  const counts = { 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
  const extraNumeric = new Set();
  let unknownCount = 0;

  for (const a of Array.isArray(achievements) ? achievements : []) {
    const yr = getAchievementYearValue(a);
    if (yr === 'Unknown') {
      unknownCount += 1;
    } else if (/^\d{4}$/.test(yr)) {
      if (counts[yr] === undefined) extraNumeric.add(yr);
      counts[yr] = (counts[yr] || 0) + 1;
    } else {
      unknownCount += 1;
    }
  }

  const orderedNumeric = [
    ...baseOrder,
    ...Array.from(extraNumeric).sort((a, b) => Number(a) - Number(b)),
  ];

  const rows = orderedNumeric.map((yr) => ({ year: yr, count: counts[yr] || 0 }));
  rows.push({ year: 'Unknown', count: unknownCount });
  return rows;
}

/**
 * Pure multi-filter helper for achievement lists/dashboards preserving role & HOD department boundaries.
 */
export function filterAchievementsByCriteria(
  achievements = [],
  {
    user = null,
    departments = [],
    department = 'All',
    category = 'All',
    level = 'All',
    status = 'All',
    year = 'All',
    type = 'All',
    search = '',
  } = {}
) {
  const deptScoped = filterHodDepartmentAchievements(achievements, user, departments);
  const isHod = String(user?.role || '').toUpperCase() === 'HOD';
  const q = String(search || '').trim().toLowerCase();

  return deptScoped.filter((a) => {
    const matchDept = isHod || matchesDepartmentFilter(a, department, departments);
    const matchCat = !category || category === 'All' || a.category === category;
    const matchLevel = !level || level === 'All' || a.level === level;
    const matchStatus = !status || status === 'All' || a.status === status;
    const matchYear = matchesAchievementYear(a, year);
    const achType = a.type || (a.team_id ? 'Team' : 'Individual');
    const matchType = !type || type === 'All' || achType === type;
    const matchSearch =
      !q ||
      (a.title && a.title.toLowerCase().includes(q)) ||
      (a.student_name && a.student_name.toLowerCase().includes(q)) ||
      (a.student_usn && a.student_usn.toLowerCase().includes(q)) ||
      (a.team_name && a.team_name.toLowerCase().includes(q));
    return matchDept && matchCat && matchLevel && matchStatus && matchYear && matchType && matchSearch;
  });
}

/**
 * Pure multi-filter helper for institutional user directories (Admin Dashboard & Manage Users).
 */
export function filterUsersByCriteria(
  users = [],
  { department = 'All', role = 'All', status = 'All', search = '' } = {}
) {
  const q = String(search || '').trim().toLowerCase();
  return (Array.isArray(users) ? users : []).filter((u) => {
    const deptName = u.department || u.dept_name || '';
    const matchDept = !department || department === 'All' || deptName === department;
    const matchRole = !role || role === 'All' || u.role === role;
    const matchStatus =
      !status ||
      status === 'All' ||
      (status === 'Active' ? Boolean(u.is_active) : !u.is_active);
    const matchSearch =
      !q ||
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.usn_or_emp_id && u.usn_or_emp_id.toLowerCase().includes(q));
    return matchDept && matchRole && matchStatus && matchSearch;
  });
}

const CLEAN_DEMO_USER_IDENTITIES = {
  '4MW99DM001': { name: 'Aarav Kini', usn_or_emp_id: '4MW99DM001' },
  '4MW99DM002': { name: 'Diya Shetty', usn_or_emp_id: '4MW99DM002' },
  '4MW99DM003': { name: 'Kiran Nayak', usn_or_emp_id: '4MW99DM003' },
  '4MW99DM004': { name: 'Meera Prabhu', usn_or_emp_id: '4MW99DM004' },
  '4MW99DM005': { name: 'Rohan Pai', usn_or_emp_id: '4MW99DM005' },
  '4MW99DM099': { name: 'Vikram Hegde', usn_or_emp_id: '4MW99DM099' },
  'DEMO-CRD-01': { name: 'Raghavendra Bhat', usn_or_emp_id: 'SMVCRD91' },
  SMVCRD91: { name: 'Raghavendra Bhat', usn_or_emp_id: 'SMVCRD91' },
  'DEMO-CRD-02': { name: 'Anitha Kamath', usn_or_emp_id: 'SMVCRD92' },
  SMVCRD92: { name: 'Anitha Kamath', usn_or_emp_id: 'SMVCRD92' },
  'DEMO-HOD-01': { name: 'Dr. Prashanth Shenoy', usn_or_emp_id: 'SMVHOD91' },
  SMVHOD91: { name: 'Dr. Prashanth Shenoy', usn_or_emp_id: 'SMVHOD91' },
  'DEMO-ADM-01': { name: 'Nithin Pai', usn_or_emp_id: 'SMVADM91' },
  SMVADM91: { name: 'Nithin Pai', usn_or_emp_id: 'SMVADM91' },
};

export function sanitizeDemoDisplayText(value) {
  if (typeof value !== 'string') return value;
  return value
    .trim()
    .replace(/^DEMO_+/i, '')
    .replace(/\s*\(DEMO\)\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function sanitizeDemoCodeText(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const mapped = CLEAN_DEMO_USER_IDENTITIES[trimmed.toUpperCase()];
  if (mapped) return mapped.usn_or_emp_id;
  if (/^DEMO-/i.test(trimmed)) {
    return trimmed.replace(/^DEMO-/i, 'SMV').replace(/-/g, '').toUpperCase();
  }
  return trimmed;
}

export function sanitizeDemoUserDisplay(user) {
  if (!user || typeof user !== 'object') return user;
  const rawCode = String(user.usn_or_emp_id || '').trim().toUpperCase();
  const mapped = CLEAN_DEMO_USER_IDENTITIES[rawCode];
  const isDemoTagged = Boolean(
    user.is_demo ||
    mapped ||
    /^DEMO_+/i.test(String(user.name || '')) ||
    /^DEMO-/i.test(rawCode)
  );
  if (!isDemoTagged) return user;

  return {
    ...user,
    name: mapped
      ? (/^DEMO_+/i.test(String(user.name || '')) ? mapped.name : String(user.name || mapped.name))
      : sanitizeDemoDisplayText(user.name),
    ...(user.usn_or_emp_id !== undefined
      ? { usn_or_emp_id: mapped ? mapped.usn_or_emp_id : sanitizeDemoCodeText(user.usn_or_emp_id) }
      : {}),
  };
}

export function sanitizeDemoPosterData(data) {
  if (!data || typeof data !== 'object') return data;
  const next = { ...data };
  for (const field of ['subHeaderText', 'title', 'teamName', 'team_name', 'captionTitle', 'caption']) {
    if (typeof next[field] === 'string') {
      next[field] = sanitizeDemoDisplayText(next[field]);
    }
  }
  if (typeof next.studentName === 'string') {
    next.studentName = next.studentName
      .split(',')
      .map((s) => sanitizeDemoDisplayText(s))
      .join(', ');
  }
  if (typeof next.studentUsn === 'string') {
    next.studentUsn = next.studentUsn
      .split(',')
      .map((s) => sanitizeDemoCodeText(s))
      .join(', ');
  }
  return next;
}
