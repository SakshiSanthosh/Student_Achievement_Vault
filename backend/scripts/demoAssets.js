'use strict';

const zlib = require('zlib');

const DEMO_TAG = 'DEMO_SAV_2026';
const DEMO_PREFIX = 'DEMO_';
const DEMO_EMAIL_REGEX = /^demo\.[a-z0-9._-]+@sode-edu\.in$/i;
const DEMO_USN_OR_EMP_REGEX = /^(?:4MW99DM\d{3}|DEMO-[A-Z]+-\d+|SMV(?:CRD|HOD|ADM)9\d+)$/i;

/**
 * Computes standard IEEE CRC-32 for valid PNG chunks.
 */
function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

/**
 * Generates a valid RGB PNG image buffer with customizable gradient/border styling
 * without any native graphics dependencies.
 */
function createSamplePngBuffer({
  width = 256,
  height = 256,
  primaryRgb = [139, 26, 58],   // SMVITM Maroon
  accentRgb = [212, 175, 55],   // Gold
  bgRgb = [250, 245, 245],      // Cream
  style = 'avatar',             // 'avatar' | 'stage' | 'poster'
} = {}) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.34;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x += 1) {
      const idx = rowStart + 1 + x * 3;
      let [r, g, b] = bgRgb;

      if (style === 'avatar') {
        const dx = x - cx;
        const dy = y - cy;
        const outerRadius = Math.min(width, height) * 0.46;
        const dist = Math.sqrt(dx * dx + dy * dy);
        // Subtle head-and-shoulders portrait silhouette inside circular badge
        const headCy = cy - outerRadius * 0.24;
        const headR = outerRadius * 0.30;
        const headDist = Math.sqrt(dx * dx + (y - headCy) * (y - headCy));

        const torsoCy = cy + outerRadius * 0.72;
        const torsoRx = outerRadius * 0.62;
        const torsoRy = outerRadius * 0.56;
        const torsoNorm = (dx * dx) / (torsoRx * torsoRx) + ((y - torsoCy) * (y - torsoCy)) / (torsoRy * torsoRy);

        const tintBg = primaryRgb.map((c) => Math.round(c * 0.14 + 245 * 0.86));

        if (dist <= outerRadius) {
          if (dist >= outerRadius - 8) {
            [r, g, b] = accentRgb;
          } else if (headDist <= headR || torsoNorm <= 1.0) {
            [r, g, b] = primaryRgb;
          } else {
            [r, g, b] = tintBg;
          }
        } else if (dist <= outerRadius + 5) {
          [r, g, b] = primaryRgb;
        }
      } else if (style === 'stage') {
        const isBorder = x < 12 || x >= width - 12 || y < 12 || y >= height - 12;
        const isHeaderBand = y < height * 0.22;
        const isPodium = y > height * 0.62 && x > width * 0.22 && x < width * 0.78;
        if (isBorder) [r, g, b] = accentRgb;
        else if (isHeaderBand || isPodium) [r, g, b] = primaryRgb;
      } else {
        // 'poster' style layout banner
        const isOuterFrame = x < 18 || x >= width - 18 || y < 18 || y >= height - 18;
        const isGoldRule = x >= 26 && x < width - 26 && (Math.abs(y - 96) < 4 || Math.abs(y - (height - 76)) < 4);
        const isTopBanner = y >= 18 && y < 92 && x >= 18 && x < width - 18;
        const isCard = y >= height * 0.32 && y <= height * 0.72 && x >= width * 0.14 && x < width * 0.86;
        if (isOuterFrame) [r, g, b] = primaryRgb;
        else if (isTopBanner) [r, g, b] = primaryRgb;
        else if (isGoldRule) [r, g, b] = accentRgb;
        else if (isCard) [r, g, b] = [255, 255, 255];
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function escapePdfText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

/**
 * Generates a valid single-page PDF certificate document that renders cleanly
 * in PDF.js and browser certificate viewers.
 */
function createSampleCertificatePdfBuffer({
  heading = 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
  certificateKind = 'CERTIFICATE OF ACHIEVEMENT (DEMO)',
  studentName = 'DEMO_Student',
  usn = '4MW99DM001',
  eventTitle = 'DEMO_Event Title',
  category = 'Technical',
  awardOrRole = 'First Prize',
  organizer = 'SMVITM Bantakal',
  eventDate = '2026-10-15',
} = {}) {
  const lines = [
    { size: 11, y: 740, text: heading },
    { size: 18, y: 695, text: certificateKind },
    { size: 12, y: 645, text: 'This temporary presentation document certifies that' },
    { size: 16, y: 612, text: `${studentName} (${usn})` },
    { size: 12, y: 575, text: `Category: ${category} | Outcome: ${awardOrRole}` },
    { size: 13, y: 540, text: `Event: ${eventTitle}` },
    { size: 11, y: 505, text: `Organizer: ${organizer} | Date: ${eventDate}` },
    { size: 9, y: 445, text: `Generated for SAV Project Demonstration (${DEMO_TAG})` },
  ];

  const streamOps = [
    '0.545 0.102 0.227 RG',
    '3 w',
    '36 390 540 385 re S',
    '0.831 0.686 0.216 RG',
    '1.5 w',
    '46 400 520 365 re S',
  ];

  for (const item of lines) {
    streamOps.push(
      'BT',
      `/F1 ${item.size} Tf`,
      '0.08 0.09 0.12 rg',
      `1 0 0 1 64 ${item.y} Tm`,
      `(${escapePdfText(item.text)}) Tj`,
      'ET'
    );
  }

  const streamContent = `${streamOps.join('\n')}\n`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function isDemoEmail(email) {
  return DEMO_EMAIL_REGEX.test(String(email || '').trim());
}

function isDemoIdentifier(value) {
  const s = String(value || '').trim();
  return s.startsWith(DEMO_PREFIX) || s.startsWith('DEMO-') || DEMO_USN_OR_EMP_REGEX.test(s);
}

/**
 * Safety verification invoked BEFORE deleting any row during demo cleanup.
 * Ensures a corrupted or edited manifest can never target existing institutional data.
 */
function assertSafeDemoCleanupCandidate(table, row) {
  if (!row || typeof row !== 'object') {
    throw new Error(`Refusing cleanup of empty or unreadable ${table} record.`);
  }

  switch (table) {
    case 'users': {
      const hasDemoFlag = row.is_demo === true;
      const hasDemoId = DEMO_USN_OR_EMP_REGEX.test(String(row.usn_or_emp_id || ''));
      if (!isDemoEmail(row.email) || (!hasDemoFlag && !hasDemoId && !String(row.name || '').startsWith(DEMO_PREFIX))) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO user (${row.user_id} / ${row.email}).`);
      }
      return true;
    }
    case 'achievements':
      if (row.is_demo !== true && !String(row.title || '').startsWith(DEMO_PREFIX)) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO achievement (${row.achievement_id} / ${row.title}).`);
      }
      return true;
    case 'participations':
      if (row.is_demo !== true && !String(row.event_name || '').startsWith(DEMO_PREFIX)) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO participation (${row.participation_id} / ${row.event_name}).`);
      }
      return true;
    case 'teams':
      if (row.is_demo !== true && !String(row.team_name || '').startsWith(DEMO_PREFIX)) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO team (${row.team_id} / ${row.team_name}).`);
      }
      return true;
    case 'poster_templates': {
      const hasDemoSub =
        /\(DEMO\)/i.test(String(row.layout_config?.subHeaderText || '')) ||
        row.layout_config?._is_demo === true ||
        row.layout_config?._demo_tag === DEMO_TAG;
      if (row.is_demo !== true && !hasDemoSub && !String(row.template_name || '').startsWith(DEMO_PREFIX)) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO poster template (${row.template_id} / ${row.template_name}).`);
      }
      return true;
    }
    case 'posters': {
      const hasDemoFile = String(row.poster_file_id || '').includes('DEMO_');
      const hasDemoTag = row.is_demo === true || row.edit_data?._is_demo === true || row.edit_data?._demo_tag === DEMO_TAG || String(row.edit_data?.title || '').startsWith(DEMO_PREFIX);
      if (!hasDemoFile && !hasDemoTag) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO poster (${row.poster_id}).`);
      }
      return true;
    }
    case 'storage':
      if (!String(row.path || '').includes('DEMO_')) {
        throw new Error(`SAFETY ABORT: Refusing to delete non-DEMO storage file (${row.bucket}/${row.path}).`);
      }
      return true;
    default:
      return true;
  }
}

/**
 * Safety verification invoked BEFORE deleting any Supabase Auth account during cleanup.
 */
function assertSafeDemoAuthUser(authUser) {
  if (!authUser || typeof authUser !== 'object') {
    throw new Error('SAFETY ABORT: Empty or unreadable Supabase Auth user.');
  }
  const hasDemoEmail = isDemoEmail(authUser.email);
  const hasDemoMeta =
    authUser.user_metadata?.demo_tag === DEMO_TAG ||
    isDemoIdentifier(authUser.user_metadata?.name) ||
    isDemoIdentifier(authUser.user_metadata?.usn_or_emp_id);

  if (!hasDemoEmail || !hasDemoMeta) {
    throw new Error(
      `SAFETY ABORT: Refusing to delete non-DEMO Auth account (${authUser.id} / ${authUser.email}).`
    );
  }
  return true;
}

/**
 * Builds the deterministic DEMO_ dataset blueprint anchored against live read-only
 * database metadata (departments, categories, existing category assignments).
 */
function buildDemoBlueprint({
  departments = [],
  unassignedCategoryIds = [2, 3, 4, 5],
  hasParticipationsTable = false,
} = {}) {
  const resolveDeptId = (preferredName, fallbackId) => {
    const match = (departments || []).find(
      (d) => String(d.dept_name || '').trim().toUpperCase() === preferredName.toUpperCase()
    );
    return match ? Number(match.dept_id) : fallbackId;
  };

  // Live schema mapping check: CSE is dept_id=3 (AI-ML is 1, AI-DS is 2)
  const cseDeptId = resolveDeptId('CSE', 3);
  const aidsDeptId = resolveDeptId('AI-DS', 2);

  const accounts = [
    {
      key: 'student_cse_1',
      name: 'Aarav Kini',
      email: 'demo.student1@sode-edu.in',
      usn_or_emp_id: '4MW99DM001',
      role: 'Student',
      dept_id: cseDeptId, // CSE
      year_of_study: 3,
      is_active: true,
      is_demo: true,
      avatarRgb: [139, 26, 58],
    },
    {
      key: 'student_cse_2',
      name: 'Diya Shetty',
      email: 'demo.student2@sode-edu.in',
      usn_or_emp_id: '4MW99DM002',
      role: 'Student',
      dept_id: cseDeptId, // CSE
      year_of_study: 3,
      is_active: true,
      is_demo: true,
      avatarRgb: [11, 37, 69],
    },
    {
      key: 'student_aids_1',
      name: 'Kiran Nayak',
      email: 'demo.student3@sode-edu.in',
      usn_or_emp_id: '4MW99DM003',
      role: 'Student',
      dept_id: aidsDeptId, // AI-DS
      year_of_study: 2,
      is_active: true,
      is_demo: true,
      avatarRgb: [22, 101, 52],
    },
    {
      key: 'student_aids_2',
      name: 'Meera Prabhu',
      email: 'demo.student4@sode-edu.in',
      usn_or_emp_id: '4MW99DM004',
      role: 'Student',
      dept_id: aidsDeptId, // AI-DS
      year_of_study: 3,
      is_active: true,
      is_demo: true,
      avatarRgb: [120, 53, 15],
    },
    {
      key: 'student_aids_3',
      name: 'Rohan Pai',
      email: 'demo.student5@sode-edu.in',
      usn_or_emp_id: '4MW99DM005',
      role: 'Student',
      dept_id: aidsDeptId, // AI-DS
      year_of_study: 4,
      is_active: true,
      is_demo: true,
      avatarRgb: [107, 33, 168],
    },
    {
      key: 'coord_alpha',
      name: 'Raghavendra Bhat',
      email: 'demo.coord1@sode-edu.in',
      usn_or_emp_id: 'SMVCRD91',
      role: 'Coordinator',
      dept_id: cseDeptId,
      year_of_study: null,
      is_active: true,
      is_demo: true,
      avatarRgb: [153, 27, 27],
    },
    {
      key: 'coord_beta',
      name: 'Anitha Kamath',
      email: 'demo.coord2@sode-edu.in',
      usn_or_emp_id: 'SMVCRD92',
      role: 'Coordinator',
      dept_id: aidsDeptId,
      year_of_study: null,
      is_active: true,
      is_demo: true,
      avatarRgb: [30, 64, 175],
    },
    {
      key: 'hod_cse',
      name: 'Dr. Prashanth Shenoy',
      email: 'demo.hod.cse@sode-edu.in',
      usn_or_emp_id: 'SMVHOD91',
      role: 'HOD',
      dept_id: cseDeptId, // Strictly CSE (live dept_id = 3); keeps AI-DS HOD (dept_id = 2) untouched
      year_of_study: null,
      is_active: true,
      is_demo: true,
      avatarRgb: [15, 23, 42],
    },
    {
      key: 'admin_demo',
      name: 'Nithin Pai',
      email: 'demo.admin@sode-edu.in',
      usn_or_emp_id: 'SMVADM91',
      role: 'Admin',
      dept_id: cseDeptId,
      year_of_study: null,
      is_active: true,
      is_demo: true,
      avatarRgb: [88, 28, 135],
    },
    {
      key: 'student_inactive',
      name: 'Vikram Hegde',
      email: 'demo.inactive@sode-edu.in',
      usn_or_emp_id: '4MW99DM099',
      role: 'Student',
      dept_id: aidsDeptId,
      year_of_study: 2,
      is_active: false,
      is_demo: true,
      avatarRgb: [100, 116, 139],
    },
  ];

  // Assign demo coordinators ONLY to currently unassigned categories (never touching Technical = 1 or any occupied category)
  const categoryNames = { 1: 'Technical', 2: 'Sports', 3: 'Cultural', 4: 'Academic', 5: 'Other' };
  const safeUnassigned = unassignedCategoryIds.filter((id) => Number(id) !== 1);
  const categoryAssignments = [];
  safeUnassigned.forEach((catId, index) => {
    const coordinatorKey = index % 2 === 0 ? 'coord_alpha' : 'coord_beta';
    categoryAssignments.push({
      category_id: Number(catId),
      category_name: categoryNames[catId] || `Category_${catId}`,
      coordinatorKey,
    });
  });

  const teams = [
    {
      key: 'team_cse_sports',
      team_name: 'Team CSE Mavericks',
      leaderKey: 'student_cse_1',
      memberKeys: ['student_cse_1', 'student_cse_2'],
    },
    {
      key: 'team_aids_tech',
      team_name: 'Team AI Innovators',
      leaderKey: 'student_aids_1',
      memberKeys: ['student_aids_1', 'student_aids_2'],
    },
    {
      key: 'team_aids_cult',
      team_name: 'Team Udupi Rhythms',
      leaderKey: 'student_aids_2',
      memberKeys: ['student_aids_2', 'student_aids_3'],
    },
  ];

  const achievements = [
    // Student 1 (CSE) — 5 records
    {
      key: 'ach_1',
      studentKey: 'student_cse_1',
      category_id: 2,
      title: 'VTU Inter-Collegiate Badminton Gold',
      level: 'State',
      position: 'First Prize',
      achievement_date: '2026-08-14',
      place: 'Bengaluru',
      organization_name: 'VTU Sports Council',
      description: 'Won First Prize in VTU Men Doubles Badminton tournament.',
      status: 'Verified',
      teamKey: 'team_cse_sports',
      hasStagePhoto: true,
      reviewerKey: 'coord_alpha',
      remarks: 'Verified official VTU gold medal certificate.',
    },
    {
      key: 'ach_2',
      studentKey: 'student_cse_1',
      category_id: 4,
      title: 'IEEE Research Paper Award',
      level: 'National',
      position: 'Best Paper Award',
      achievement_date: '2026-09-05',
      place: 'NITK Surathkal',
      organization_name: 'IEEE Mangalore Subsection',
      description: 'Awarded Best Student Paper Award in Embedded AI Systems track.',
      status: 'Verified',
      reviewerKey: 'coord_beta',
      remarks: 'Paper presentation medal and conference proceedings confirmed.',
    },
    {
      key: 'ach_3',
      studentKey: 'student_cse_1',
      category_id: 2,
      title: 'SMVITM Annual Athletics 400m Sprint',
      level: 'College',
      position: 'Second Prize',
      achievement_date: '2026-10-02',
      place: 'Bantakal',
      organization_name: 'SMVITM Physical Education',
      description: 'Secured Silver Medal in Annual Sports Meet 400m relay.',
      status: 'Pending',
    },
    {
      key: 'ach_4',
      studentKey: 'student_cse_1',
      category_id: 5,
      title: 'NSS Best Volunteer Award',
      level: 'College',
      position: 'Winner',
      achievement_date: '2026-07-22',
      place: 'Udupi',
      organization_name: 'SMVITM NSS Unit',
      description: 'Awarded Best Student Community Lead for rural digital literacy drive.',
      status: 'Rejected',
      reviewerKey: 'coord_alpha',
      remarks: 'Coordinator Feedback: Uploaded scan cropped the NSS Coordinator seal. Please re-upload full certificate.',
    },
    {
      key: 'ach_5',
      studentKey: 'student_cse_1',
      category_id: 5,
      title: 'NSS Best Volunteer Award Resubmitted',
      level: 'College',
      position: 'Winner',
      achievement_date: '2026-07-23',
      place: 'Udupi',
      organization_name: 'SMVITM NSS Unit',
      description: 'Re-submitted complete high-resolution certificate showing institutional seal.',
      status: 'Pending',
      resubmissionOfKey: 'ach_4',
      resubmission_cycle: 1,
    },

    // Student 2 (CSE) — 4 records
    {
      key: 'ach_6',
      studentKey: 'student_cse_2',
      category_id: 2,
      title: 'State Table Tennis Championship Medal',
      level: 'State',
      position: 'First Place',
      achievement_date: '2026-08-29',
      place: 'Mysuru',
      organization_name: 'Karnataka Youth Sports Federation',
      description: 'Secured First Place in Women Singles Table Tennis finals.',
      status: 'Verified',
      hasStagePhoto: true,
      reviewerKey: 'coord_alpha',
      remarks: 'Approved state championship medal.',
    },
    {
      key: 'ach_7',
      studentKey: 'student_cse_2',
      category_id: 3,
      title: 'VTU Classical Solo Dance Winner',
      level: 'State',
      position: 'First Prize',
      achievement_date: '2026-09-18',
      place: 'Belagavi',
      organization_name: 'VTU Youth Fest',
      description: 'Won First Prize in Bharatanatyam solo competition at VTU Yuva Taranga.',
      status: 'Verified',
      reviewerKey: 'coord_alpha',
      remarks: 'Cultural fest winner certificate verified.',
    },
    {
      key: 'ach_8',
      studentKey: 'student_cse_2',
      category_id: 4,
      title: 'SMVITM Academic Topper Prize',
      level: 'College',
      position: 'First Rank',
      achievement_date: '2026-10-10',
      place: 'Bantakal',
      organization_name: 'SMVITM Academic Council',
      description: 'Awarded Department Academic Excellence Prize for highest SGPA.',
      status: 'Pending',
    },
    {
      key: 'ach_9',
      studentKey: 'student_cse_2',
      category_id: 1,
      title: 'HackVerse Coastal Finals Runner Up',
      level: 'National',
      position: 'Runner Up',
      achievement_date: '2026-09-25',
      place: 'Mangaluru',
      organization_name: 'NITK IEEE Computer Society',
      description: 'Secured 2nd Place building real-time campus bus telemetry platform.',
      status: 'Pending',
    },

    // Student 3 (AI-DS) — 4 records
    {
      key: 'ach_10',
      studentKey: 'student_aids_1',
      category_id: 1,
      title: 'Smart AI Hackathon Champions',
      level: 'National',
      position: 'Winner',
      achievement_date: '2026-09-12',
      place: 'Bengaluru',
      organization_name: 'KSCST Innovation Wing',
      description: 'Won National AI Hackathon First Prize with team prototype.',
      status: 'Verified',
      teamKey: 'team_aids_tech',
      hasStagePhoto: true,
      reviewerKey: 'admin_demo',
      remarks: 'Verified national team winner award.',
    },
    {
      key: 'ach_11',
      studentKey: 'student_aids_1',
      category_id: 4,
      title: 'National Math Olympiad Merit Prize',
      level: 'National',
      position: 'Third Prize',
      achievement_date: '2026-08-08',
      place: 'Manipal',
      organization_name: 'MIT Mathematics Forum',
      description: 'Secured Third Prize in Inter-Collegiate Applied Statistics Contest.',
      status: 'Verified',
      reviewerKey: 'coord_beta',
      remarks: 'Approved merit prize.',
    },
    {
      key: 'ach_12',
      studentKey: 'student_aids_1',
      category_id: 2,
      title: 'Inter-Branch Chess Trophy',
      level: 'College',
      position: 'Champion',
      achievement_date: '2026-10-18',
      place: 'Bantakal',
      organization_name: 'SMVITM Chess Club',
      description: 'Undefeated first place finish in rapid chess finals.',
      status: 'Pending',
    },
    {
      key: 'ach_13',
      studentKey: 'student_aids_1',
      category_id: 3,
      title: 'Campus Photography Award',
      level: 'College',
      position: 'Second Prize',
      achievement_date: '2026-07-11',
      place: 'Bantakal',
      organization_name: 'SMVITM Media Club',
      description: 'Second prize in Varnothsava photography showcase.',
      status: 'Rejected',
      reviewerKey: 'coord_alpha',
      remarks: 'Please upload the signed organizer certificate instead of event pass.',
    },

    // Student 4 (AI-DS) — 5 records
    {
      key: 'ach_14',
      studentKey: 'student_aids_2',
      category_id: 3,
      title: 'Udupi Youth Choir First Prize',
      level: 'State',
      position: 'First Prize',
      achievement_date: '2026-09-09',
      place: 'Udupi',
      organization_name: 'District Cultural Academy',
      description: 'Group classical choir won First Prize across 24 teams.',
      status: 'Verified',
      teamKey: 'team_aids_cult',
      hasStagePhoto: true,
      reviewerKey: 'coord_alpha',
      remarks: 'Verified team cultural trophy.',
    },
    {
      key: 'ach_15',
      studentKey: 'student_aids_2',
      category_id: 1,
      title: 'Data Science Ideathon Winner',
      level: 'State',
      position: 'First Place',
      achievement_date: '2026-08-21',
      place: 'Hubballi',
      organization_name: 'KLE Tech AI Hub',
      description: 'First Place award for agricultural yield forecasting dashboard.',
      status: 'Verified',
      reviewerKey: 'admin_demo',
      remarks: 'Verified state ideathon first prize.',
    },
    {
      key: 'ach_16',
      studentKey: 'student_aids_2',
      category_id: 5,
      title: 'Eco Campus Innovation Award',
      level: 'College',
      position: 'First Prize',
      achievement_date: '2026-10-14',
      place: 'Bantakal',
      organization_name: 'SMVITM Green Club',
      description: 'Awarded First Prize for campus solar waste segregation model.',
      status: 'Pending',
    },
    {
      key: 'ach_17',
      studentKey: 'student_aids_2',
      category_id: 4,
      title: 'Inter-Collegiate Debate Award',
      level: 'State',
      position: 'Second Prize',
      achievement_date: '2026-09-29',
      place: 'Mangaluru',
      organization_name: 'St. Aloysius Literary Union',
      description: 'Won Runner-Up trophy in English Parliamentary Debate.',
      status: 'Pending',
    },
    {
      key: 'ach_18',
      studentKey: 'student_aids_2',
      category_id: 2,
      title: 'Badminton Mixed Doubles Cup',
      level: 'College',
      position: 'Winner',
      achievement_date: '2026-07-19',
      place: 'Bantakal',
      organization_name: 'SMVITM Sports Committee',
      description: 'Awarded gold trophy in college badminton mixed doubles.',
      status: 'Rejected',
      reviewerKey: 'coord_alpha',
      remarks: 'Date mismatch on submitted proof; verify and re-submit.',
    },

    // Student 5 (AI-DS) — 4 records
    {
      key: 'ach_19',
      studentKey: 'student_aids_3',
      category_id: 5,
      title: 'IEEE Student Branch Leadership Award',
      level: 'International',
      position: 'Best Volunteer Award',
      achievement_date: '2026-08-30',
      place: 'Online / Region 10',
      organization_name: 'IEEE Region 10 SAC',
      description: 'Received International IEEE R10 Emerging Student Volunteer Award.',
      status: 'Verified',
      reviewerKey: 'coord_beta',
      remarks: 'Verified IEEE R10 leadership certificate.',
    },
    {
      key: 'ach_20',
      studentKey: 'student_aids_3',
      category_id: 4,
      title: 'ACM Coding Contest Merit Award',
      level: 'National',
      position: 'Top 10 Award',
      achievement_date: '2026-09-14',
      place: 'Amritapuri',
      organization_name: 'ACM India Council',
      description: 'Awarded Honorable Mention Prize at Regional Programming Finals.',
      status: 'Verified',
      reviewerKey: 'coord_beta',
      remarks: 'Approved ACM India scorecard & award.',
    },
    {
      key: 'ach_21',
      studentKey: 'student_aids_3',
      category_id: 3,
      title: 'State Theatre Skit Award',
      level: 'State',
      position: 'Best Actor Prize',
      achievement_date: '2026-10-05',
      place: 'Shivamogga',
      organization_name: 'Karnataka Nataka Academy',
      description: 'Awarded Best Supporting Actor prize in state-level one-act play.',
      status: 'Verified',
      reviewerKey: 'coord_alpha',
      remarks: 'Cultural state award approved.',
    },
    {
      key: 'ach_22',
      studentKey: 'student_aids_3',
      category_id: 2,
      title: 'District Cricket Cup Runner Up',
      level: 'State',
      position: 'Second Prize',
      achievement_date: '2026-07-28',
      place: 'Udupi',
      organization_name: 'Udupi Cricket Association',
      description: 'Team captaincy certificate missing official tournament stamp.',
      status: 'Rejected',
      reviewerKey: 'coord_alpha',
      remarks: 'Team roster certificate lacks match referee signature.',
    },
  ].map((ach) => ({
    ...ach,
    achievement_year:
      ach.achievement_year !== undefined
        ? ach.achievement_year
        : (ach.achievement_date ? Number(String(ach.achievement_date).slice(0, 4)) : null),
  }));

  // Participations (only seeded when Migration 008 public.participations exists live)
  const participations = [
    {
      key: 'part_1',
      studentKey: 'student_cse_1',
      category_id: 1,
      event_name: 'Cloud Native Kubernetes Hands-on Workshop',
      organizer_name: 'SMVITM CSI Student Chapter',
      event_date: '2026-09-01',
      level: 'College',
      participation_type: 'Individual',
      place: 'Seminar Hall 1, Bantakal',
      description: 'Attended full-day workshop on container orchestration and CI/CD pipelines.',
    },
    {
      key: 'part_2',
      studentKey: 'student_cse_1',
      category_id: 5,
      event_name: 'Swachh Coastal Sustainability Drive',
      organizer_name: 'Kaup Environmental Trust',
      event_date: '2026-08-12',
      level: 'State',
      participation_type: 'Team',
      teamKey: 'team_cse_sports',
      team_name: 'Team CSE Mavericks',
      place: 'Kaup Beach',
      description: 'Participated in coastal conservation awareness rally.',
    },
    {
      key: 'part_3',
      studentKey: 'student_cse_2',
      category_id: 3,
      event_name: 'Varnothsava Folk Music Ensemble Participation',
      organizer_name: 'SMVITM Cultural Committee',
      event_date: '2026-09-19',
      level: 'College',
      participation_type: 'Individual',
      place: 'SMVITM Auditorium',
      description: 'Performed as vocalist during annual college cultural festival.',
    },
    {
      key: 'part_4',
      studentKey: 'student_aids_1',
      category_id: 4,
      event_name: 'International Symposium on Responsible AI',
      organizer_name: 'IISc Bengaluru Outreach',
      event_date: '2026-08-25',
      level: 'International',
      participation_type: 'Individual',
      place: 'Online',
      description: 'Completed 3-day research symposium on AI ethics and governance.',
    },
    {
      key: 'part_5',
      studentKey: 'student_aids_2',
      category_id: 2,
      event_name: 'Udupi Coastal 10K Marathon Run',
      organizer_name: 'Manipal Runners Club',
      event_date: '2026-09-07',
      level: 'State',
      participation_type: 'Individual',
      place: 'Manipal',
      description: 'Completed 10 km endurance run with timing certificate.',
    },
    {
      key: 'part_6',
      studentKey: 'student_aids_3',
      category_id: 1,
      event_name: 'Open Source Contributors Bootcamp',
      organizer_name: 'FOSSEE IIT Bombay',
      event_date: '2026-10-08',
      level: 'National',
      participation_type: 'Individual',
      place: 'Online',
      description: 'Submitted two pull requests during national open-source sprint.',
    },
  ];

  const posterTemplates = [
    {
      key: 'tpl_emerald',
      template_name: 'SMVITM Emerald Showcase',
      category: 'Sports',
      layout_config: {
        headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
        subHeaderText: 'SMVITM, BANTAKAL | EXCELLENCE SHOWCASE',
        congratsText: 'CONGRATULATIONS',
        photoShape: 'circle',
        primaryColor: '#065F46',
        accentColor: '#D4AF37',
        bgColor: '#F0FDF4',
        textColor: '#0F172A',
        fontHeading: 'Outfit',
        _is_demo: true,
        _demo_tag: DEMO_TAG,
      },
      is_active: true,
    },
    {
      key: 'tpl_crimson',
      template_name: 'SMVITM Crimson Gala',
      category: 'Cultural',
      layout_config: {
        headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
        subHeaderText: 'SMVITM, BANTAKAL | CULTURAL & ACADEMIC PRIDE',
        congratsText: 'PROUD MILESTONE',
        photoShape: 'rounded',
        primaryColor: '#8B1A3A',
        accentColor: '#F59E0B',
        bgColor: '#FFFBF5',
        textColor: '#1E293B',
        fontHeading: 'Outfit',
        _is_demo: true,
        _demo_tag: DEMO_TAG,
      },
      is_active: true,
    },
  ];

  const posters = [
    {
      key: 'poster_published_cse_sports',
      primaryAchievementKey: 'ach_1',
      linkedAchievementKeys: ['ach_1', 'ach_6'], // Multi-achievement CSE Sports poster
      templateKey: 'tpl_emerald',
      generatedByKey: 'coord_alpha',
      is_published: true,
      posterStyleRgb: [6, 95, 70],
      captionTitle: 'CSE Sports Champions (Badminton & Table Tennis)',
    },
    {
      key: 'poster_published_cse_acad',
      primaryAchievementKey: 'ach_2',
      linkedAchievementKeys: ['ach_2'], // Published CSE Academic poster (HOD CSE visible)
      templateKey: 'tpl_crimson',
      generatedByKey: 'coord_beta',
      is_published: true,
      posterStyleRgb: [11, 37, 69],
      captionTitle: 'IEEE National Research Paper Recognition',
    },
    {
      key: 'poster_published_aids_cult',
      primaryAchievementKey: 'ach_14',
      linkedAchievementKeys: ['ach_14'], // Published AI-DS Cultural poster (proves CSE HOD cannot access AI-DS!)
      templateKey: 'tpl_crimson',
      generatedByKey: 'coord_alpha',
      is_published: true,
      posterStyleRgb: [139, 26, 58],
      captionTitle: 'AI-DS Cultural Choir Champions',
    },
    {
      key: 'poster_draft_unpublished',
      primaryAchievementKey: 'ach_7',
      linkedAchievementKeys: ['ach_7'], // Unpublished draft (Coordinator edit/publish test; hidden from Student & HOD)
      templateKey: 'tpl_crimson',
      generatedByKey: 'coord_alpha',
      is_published: false,
      posterStyleRgb: [107, 33, 168],
      captionTitle: 'Draft VTU Classical Dance Poster (Unpublished)',
    },
  ];

  const reportLogs = [
    {
      generatedByKey: 'coord_alpha',
      format: 'PDF',
      filters_used: { demo_tag: DEMO_TAG, role: 'Coordinator', categories: safeUnassigned.slice(0, 2) },
    },
    {
      generatedByKey: 'hod_cse',
      format: 'Excel',
      filters_used: { demo_tag: DEMO_TAG, role: 'Hod', dept_id: cseDeptId, department: 'CSE' },
    },
    {
      generatedByKey: 'admin_demo',
      format: 'PDF',
      filters_used: { demo_tag: DEMO_TAG, role: 'Admin', scope: 'Institution' },
    },
  ];

  return {
    demoTag: DEMO_TAG,
    hasParticipationsTable,
    accounts,
    categoryAssignments,
    teams,
    achievements,
    participations,
    posterTemplates,
    posters,
    reportLogs,
  };
}

module.exports = {
  DEMO_TAG,
  DEMO_PREFIX,
  isDemoEmail,
  isDemoIdentifier,
  createSamplePngBuffer,
  createSampleCertificatePdfBuffer,
  assertSafeDemoCleanupCandidate,
  assertSafeDemoAuthUser,
  buildDemoBlueprint,
};
