'use strict';

// Structural institutional identifier codes assigned only to demo seed accounts.
// Supports both legacy DEMO-* staff IDs (pre-Migration 009) and clean SMV*9x IDs (post-Migration 009).
// Never relies on mutable display names or email text alone.
const DEMO_USN_OR_EMP_REGEX = /^(?:4MW99DM\d{3}|DEMO-[A-Z]+-\d+|SMV(?:CRD|HOD|ADM)9\d+)$/i;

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

function stripDemoDisplayMarkers(value) {
  if (typeof value !== 'string') return value;
  return value
    .trim()
    .replace(/^DEMO_+/i, '')
    .replace(/\s*\(DEMO\)\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sanitizeDemoCodeDisplay(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const mapped = CLEAN_DEMO_USER_IDENTITIES[trimmed.toUpperCase()];
  if (mapped) return mapped.usn_or_emp_id;
  if (/^DEMO-/i.test(trimmed)) {
    return trimmed.replace(/^DEMO-/i, 'SMV').replace(/-/g, '').toUpperCase();
  }
  return trimmed;
}

/**
 * Cleans visible DEMO prefixes/tags from a user record ONLY when the record is
 * already classified as demo (`is_demo = true` or structural demo code).
 * Never alters `is_demo`, `user_id`, `role`, `dept_id`, or genuine accounts.
 */
function sanitizeDemoUserDisplay(user) {
  if (!user || typeof user !== 'object') return user;
  if (!isDemoAccount(user)) return user;

  const rawCode = String(user.usn_or_emp_id || user.usn || '').trim().toUpperCase();
  const mapped = CLEAN_DEMO_USER_IDENTITIES[rawCode];

  const cleanName = mapped
    ? (/^DEMO_+/i.test(String(user.name || '')) ? mapped.name : String(user.name || mapped.name))
    : stripDemoDisplayMarkers(user.name);
  const cleanCode = mapped
    ? mapped.usn_or_emp_id
    : sanitizeDemoCodeDisplay(user.usn_or_emp_id || user.usn);

  return {
    ...user,
    ...(user.name !== undefined ? { name: cleanName } : {}),
    ...(user.usn_or_emp_id !== undefined ? { usn_or_emp_id: cleanCode } : {}),
    ...(user.usn !== undefined ? { usn: cleanCode } : {}),
  };
}

/**
 * Sanitizes visible poster `edit_data` and template layout strings for demo
 * posters/templates without modifying internal `_is_demo` / `_demo_tag` flags.
 */
function sanitizeDemoPosterEditData(editData, isDemo = false) {
  if (!editData || typeof editData !== 'object') return editData;
  const flaggedDemo = Boolean(isDemo || editData._is_demo === true || editData._demo_tag);
  if (!flaggedDemo) return editData;

  const next = { ...editData };
  for (const key of ['title', 'teamName', 'team_name', 'subHeaderText', 'captionTitle', 'caption']) {
    if (typeof next[key] === 'string') {
      next[key] = stripDemoDisplayMarkers(next[key]);
    }
  }
  if (typeof next.studentName === 'string') {
    next.studentName = next.studentName
      .split(',')
      .map((part) => stripDemoDisplayMarkers(part))
      .join(', ');
  }
  if (typeof next.studentUsn === 'string') {
    next.studentUsn = next.studentUsn
      .split(',')
      .map((part) => sanitizeDemoCodeDisplay(part))
      .join(', ');
  }
  if (Array.isArray(next.members)) {
    next.members = next.members.map((m) =>
      sanitizeDemoUserDisplay({ ...m, is_demo: true })
    );
  }
  if (Array.isArray(next.students)) {
    next.students = next.students.map((s) => ({
      ...sanitizeDemoUserDisplay({ ...s, is_demo: true }),
      ...(typeof s?.title === 'string' ? { title: stripDemoDisplayMarkers(s.title) } : {}),
    }));
  }
  if (Array.isArray(next.achievements)) {
    next.achievements = next.achievements.map((a) => ({
      ...a,
      ...(typeof a?.title === 'string' ? { title: stripDemoDisplayMarkers(a.title) } : {}),
      ...(typeof a?.student_name === 'string' ? { student_name: stripDemoDisplayMarkers(a.student_name) } : {}),
      ...(typeof a?.student_usn === 'string' ? { student_usn: sanitizeDemoCodeDisplay(a.student_usn) } : {}),
      ...(typeof a?.studentName === 'string' ? { studentName: stripDemoDisplayMarkers(a.studentName) } : {}),
      ...(typeof a?.studentUsn === 'string' ? { studentUsn: sanitizeDemoCodeDisplay(a.studentUsn) } : {}),
    }));
  }
  return next;
}

/**
 * Determines whether an authenticated or directory user belongs to the demo scope.
 * Prefers the authoritative database `is_demo` boolean flag, with fallback only
 * to immutable structural demo serial codes when running against pre-Migration-009 schemas.
 */
function isDemoAccount(user) {
  if (!user || typeof user !== 'object') return false;
  if (typeof user.is_demo === 'boolean') {
    return user.is_demo;
  }
  const idCode = String(user.usn_or_emp_id || '').trim();
  return idCode ? DEMO_USN_OR_EMP_REGEX.test(idCode) : false;
}

/**
 * Builds a lookup Map<user_id, user> for fast demo-scope resolution across records.
 */
function buildUsersScopeMap(users = []) {
  const map = new Map();
  if (Array.isArray(users)) {
    for (const u of users) {
      if (u && u.user_id != null) {
        map.set(Number(u.user_id), u);
      }
    }
  }
  return map;
}

/**
 * Resolves whether a domain record (achievement, poster, report log, team, template, participation)
 * belongs to the demo environment.
 */
function resolveRecordDemoScope(record, ownerMap = null) {
  if (!record || typeof record !== 'object') return false;
  if (typeof record.is_demo === 'boolean') {
    return record.is_demo;
  }

  if (ownerMap instanceof Map) {
    for (const fkField of ['student_id', 'generated_by', 'created_by', 'coordinator_id', 'verified_by']) {
      if (record[fkField] != null && ownerMap.has(Number(record[fkField]))) {
        return isDemoAccount(ownerMap.get(Number(record[fkField])));
      }
    }
  }

  if (record.users && typeof record.users === 'object') {
    return isDemoAccount(record.users);
  }
  if (record.owner && typeof record.owner === 'object') {
    return isDemoAccount(record.owner);
  }

  if (
    record.edit_data?._is_demo === true ||
    record.edit_data?._demo_tag ||
    record.layout_config?._is_demo === true ||
    record.layout_config?._demo_tag ||
    record.filters_used?.demo_tag ||
    (typeof record.poster_file_id === 'string' && record.poster_file_id.includes('DEMO_')) ||
    (typeof record.layout_config?.subHeaderText === 'string' && /\(DEMO\)/i.test(record.layout_config.subHeaderText))
  ) {
    return true;
  }

  return false;
}

function matchesAccountScope(record, actorUser, ownerMap = null) {
  const actorIsDemo = isDemoAccount(actorUser);
  const recordIsDemo = resolveRecordDemoScope(record, ownerMap);
  return actorIsDemo === recordIsDemo;
}

function assertSameDemoScope(
  record,
  actorUser,
  message = 'Access denied: Cross-environment access between demo and institutional records is prohibited.',
  ownerMap = null
) {
  if (!record || !actorUser) return;
  if (!matchesAccountScope(record, actorUser, ownerMap)) {
    throw Object.assign(new Error(message), { statusCode: 403 });
  }
}

module.exports = {
  DEMO_USN_OR_EMP_REGEX,
  CLEAN_DEMO_USER_IDENTITIES,
  isDemoAccount,
  stripDemoDisplayMarkers,
  sanitizeDemoCodeDisplay,
  sanitizeDemoUserDisplay,
  sanitizeDemoPosterEditData,
  buildUsersScopeMap,
  resolveRecordDemoScope,
  matchesAccountScope,
  assertSameDemoScope,
};
