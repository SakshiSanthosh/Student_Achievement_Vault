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

/**
 * Returns the achievement's DB `achievement_year` as a 4-digit string or `'Unknown'` when NULL.
 */
export function getAchievementYearValue(achievement) {
  if (!achievement) return 'Unknown';
  const raw = achievement.achievement_year;
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return 'Unknown';
  }
  const text = String(raw).trim();
  if (/^(unknown|null)$/i.test(text)) return 'Unknown';
  return text;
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
