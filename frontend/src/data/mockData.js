// Mock data for SMVITM Digital Student Achievement Vault

export const HOD_NAME = 'Dr. Tejaswini H';
export const COORDINATOR_NAME = 'Dr. Renita Sharon Monis';
export const ADMIN_NAME = 'Dr. Nagaraj Bhat';

// Pre-generated SVG placeholders for avatars and certificates to guarantee 100% offline reliability
export const createAvatarSvg = (name, bg = '#8B1A3A', textCol = '#FFFFFF') => {
  const initials = name
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
    <rect width="100" height="100" fill="${bg}" rx="50"/>
    <text x="50" y="58" font-family="Arial, sans-serif" font-size="36" font-weight="bold" fill="${textCol}" text-anchor="middle" dominant-baseline="middle">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const createCertificateSvg = (studentName, title, category, position, date, college = "SMVITM Bantakal") => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560">
    <defs>
      <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#8B1A3A" />
        <stop offset="50%" stop-color="#D4AF37" />
        <stop offset="100%" stop-color="#8B1A3A" />
      </linearGradient>
    </defs>
    <rect width="800" height="560" fill="#FCFAF8" />
    <rect x="20" y="20" width="760" height="520" fill="none" stroke="url(#borderGrad)" stroke-width="8" rx="8" />
    <rect x="35" y="35" width="730" height="490" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="6,4" />
    
    <!-- College Header -->
    <text x="400" y="80" font-family="'Times New Roman', serif" font-size="20" font-weight="bold" fill="#8B1A3A" text-anchor="middle" letter-spacing="2">SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY &amp; MANAGEMENT</text>
    <text x="400" y="105" font-family="Arial, sans-serif" font-size="13" fill="#64748B" text-anchor="middle">A Unit of Shri Sode Vadiraja Mutt Education Trust, Udupi | Bantakal, Udupi - 574115</text>
    <text x="400" y="130" font-family="Arial, sans-serif" font-size="14" font-weight="600" fill="#0B2545" text-anchor="middle">DIGITAL STUDENT ACHIEVEMENT VAULT</text>
    
    <!-- Certificate Title -->
    <path d="M 280 155 Q 400 170 520 155" fill="none" stroke="#D4AF37" stroke-width="2"/>
    <text x="400" y="185" font-family="'Times New Roman', serif" font-size="32" font-style="italic" font-weight="bold" fill="#8B1A3A" text-anchor="middle">Certificate of Achievement</text>
    <text x="400" y="215" font-family="Arial, sans-serif" font-size="14" fill="#64748B" text-anchor="middle">PROUDLY PRESENTED TO</text>
    
    <!-- Student Name -->
    <text x="400" y="260" font-family="Georgia, serif" font-size="30" font-weight="bold" fill="#1A181B" text-anchor="middle">${studentName}</text>
    <line x1="220" y1="275" x2="580" y2="275" stroke="#C00000" stroke-width="1.5" />
    
    <!-- Achievement Details -->
    <text x="400" y="315" font-family="Arial, sans-serif" font-size="15" fill="#334155" text-anchor="middle">for securing <tspan font-weight="bold" fill="#8B1A3A">${position}</tspan> in</text>
    <text x="400" y="350" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#0B2545" text-anchor="middle">${title}</text>
    <text x="400" y="380" font-family="Arial, sans-serif" font-size="14" fill="#64748B" text-anchor="middle">under the category of <tspan font-weight="bold">${category}</tspan> on ${date}</text>
    
    <!-- Seal & Signatures -->
    <circle cx="400" cy="445" r="32" fill="#FEF3C7" stroke="#D4AF37" stroke-width="3" />
    <text x="400" y="445" font-family="Georgia, serif" font-size="10" font-weight="bold" fill="#8B1A3A" text-anchor="middle">OFFICIAL</text>
    <text x="400" y="458" font-family="Georgia, serif" font-size="9" font-weight="bold" fill="#8B1A3A" text-anchor="middle">SEAL</text>
    
    <line x1="120" y1="465" x2="260" y2="465" stroke="#475569" stroke-width="1" />
    <text x="190" y="482" font-family="Arial, sans-serif" font-size="12" font-weight="600" fill="#334155" text-anchor="middle">Coordinator</text>
    <text x="190" y="497" font-family="Arial, sans-serif" font-size="10" fill="#64748B" text-anchor="middle">SMVITM Bantakal</text>
    
    <line x1="540" y1="465" x2="680" y2="465" stroke="#475569" stroke-width="1" />
    <text x="610" y="482" font-family="Arial, sans-serif" font-size="12" font-weight="600" fill="#334155" text-anchor="middle">Principal / Dean</text>
    <text x="610" y="497" font-family="Arial, sans-serif" font-size="10" fill="#64748B" text-anchor="middle">SMVITM, Bantakal</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const createEventPhotoSvg = (eventTitle, ceremonyText = 'Prize Distribution Ceremony', bgGradient = ['#1E293B', '#0F172A']) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
    <defs>
      <linearGradient id="eventBg_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgGradient[0]}" />
        <stop offset="100%" stop-color="${bgGradient[1]}" />
      </linearGradient>
      <linearGradient id="goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#D4AF37" />
        <stop offset="50%" stop-color="#FDE047" />
        <stop offset="100%" stop-color="#D4AF37" />
      </linearGradient>
    </defs>
    <rect width="800" height="500" rx="16" fill="url(#eventBg_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" />
    <!-- Stage spotlights -->
    <circle cx="200" cy="80" r="140" fill="#D4AF37" opacity="0.12" />
    <circle cx="600" cy="80" r="140" fill="#8B1A3A" opacity="0.15" />
    <!-- Backdrop banner -->
    <rect x="60" y="50" width="680" height="130" rx="12" fill="#FFFFFF" opacity="0.06" stroke="#D4AF37" stroke-width="1.5" />
    <text x="400" y="95" font-family="'Outfit', sans-serif" font-size="22" font-weight="bold" fill="#F8FAFC" text-anchor="middle" letter-spacing="1">SMVITM BANTAKAL • EVENT FELICITATION</text>
    <text x="400" y="130" font-family="'Inter', sans-serif" font-size="16" font-weight="600" fill="url(#goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" text-anchor="middle">${eventTitle.toUpperCase()}</text>
    
    <!-- Stage Podium / Trophy Graphic -->
    <g transform="translate(400, 310)">
      <!-- Golden Trophy Icon -->
      <path d="M -30 -60 L 30 -60 L 22 -15 C 18 10 -18 10 -22 -15 Z" fill="url(#goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" stroke="#B45309" stroke-width="2"/>
      <path d="M -30 -50 C -45 -50 -45 -25 -22 -20" fill="none" stroke="url(#goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" stroke-width="4" stroke-linecap="round"/>
      <path d="M 30 -50 C 45 -50 45 -25 22 -20" fill="none" stroke="url(#goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" stroke-width="4" stroke-linecap="round"/>
      <rect x="-8" y="0" width="16" height="28" fill="#D4AF37" />
      <rect x="-35" y="28" width="70" height="18" rx="4" fill="#8B1A3A" stroke="#D4AF37" stroke-width="2"/>
      <text x="0" y="42" font-family="'Inter', sans-serif" font-size="10" font-weight="bold" fill="#FEF08A" text-anchor="middle">CHAMPIONS</text>
      <!-- Cheering Team Silhouette -->
      <circle cx="-130" cy="-20" r="18" fill="#94A3B8" />
      <path d="M -160 35 C -160 0 -100 0 -100 35 Z" fill="#64748B" />
      <circle cx="-70" cy="-30" r="18" fill="#CBD5E1" />
      <path d="M -100 35 C -100 -10 -40 -10 -40 35 Z" fill="#94A3B8" />
      <circle cx="70" cy="-30" r="18" fill="#CBD5E1" />
      <path d="M 40 35 C 40 -10 100 -10 100 35 Z" fill="#94A3B8" />
      <circle cx="130" cy="-20" r="18" fill="#94A3B8" />
      <path d="M 100 35 C 100 0 160 0 160 35 Z" fill="#64748B" />
    </g>
    <!-- Stage Floor -->
    <rect x="40" y="380" width="720" height="8" rx="4" fill="url(#goldShine_${eventTitle.replace(/[^a-zA-Z0-9]/g, '_')})" />
    <!-- Caption Pill -->
    <rect x="230" y="415" width="340" height="38" rx="19" fill="#8B1A3A" stroke="#D4AF37" stroke-width="1.5"/>
    <text x="400" y="439" font-family="'Inter', sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF" text-anchor="middle">★ ${ceremonyText} ★</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const DEPARTMENTS = [
  'Artificial Intelligence and Data Science',
  'Artificial Intelligence and Machine Learning',
  'Computer Science and Engineering',
  'Electronics and Communication Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Master of Business Administration (MBA)',
];

export const INITIAL_DEPARTMENTS = [
  { dept_id: 'DEPT_AIDS', dept_name: 'Artificial Intelligence and Data Science' },
  { dept_id: 'DEPT_AIML', dept_name: 'Artificial Intelligence and Machine Learning' },
  { dept_id: 'DEPT_CSE', dept_name: 'Computer Science and Engineering' },
  { dept_id: 'DEPT_ECE', dept_name: 'Electronics and Communication Engineering' },
  { dept_id: 'DEPT_MECH', dept_name: 'Mechanical Engineering' },
  { dept_id: 'DEPT_CIVIL', dept_name: 'Civil Engineering' },
  { dept_id: 'DEPT_MBA', dept_name: 'Master of Business Administration (MBA)' },
];

export const INITIAL_CATEGORIES = [
  { category_id: 'CAT_TECH', category_name: 'Technical' },
  { category_id: 'CAT_SPORTS', category_name: 'Sports' },
  { category_id: 'CAT_CULT', category_name: 'Cultural' },
  { category_id: 'CAT_ACAD', category_name: 'Academic' },
  { category_id: 'CAT_INTERN', category_name: 'Internship' },
  { category_id: 'CAT_OTHER', category_name: 'Other' },
];

export const INITIAL_USERS = [
  // 1 Admin
  {
    user_id: 'USR_ADM_01',
    usn_or_emp_id: 'EMP-ADM-001',
    name: ADMIN_NAME,
    email: 'admin@sode-edu.in',
    role: 'ADMIN',
    department: 'Basic Sciences and Humanities',
    year_of_study: null,
    photo_url: createAvatarSvg(ADMIN_NAME, '#5C1227'),
    is_active: true,
    created_at: '2025-01-05T09:00:00Z',
  },
  // 1 HOD
  {
    user_id: 'USR_HOD_01',
    usn_or_emp_id: 'EMP-HOD-001',
    name: HOD_NAME,
    email: 'hod@sode-edu.in',
    role: 'HOD',
    department: 'Computer Science and Engineering',
    year_of_study: null,
    photo_url: createAvatarSvg(HOD_NAME, '#0B2545'),
    is_active: true,
    created_at: '2025-01-08T09:30:00Z',
  },
  // 3 Coordinators (Faculty role)
  {
    user_id: 'USR_FAC_01',
    usn_or_emp_id: 'EMP-FAC-101',
    name: COORDINATOR_NAME,
    email: 'coordinator@sode-edu.in',
    role: 'FACULTY',
    department: 'Computer Science and Engineering',
    year_of_study: null,
    photo_url: createAvatarSvg(COORDINATOR_NAME, '#8B1A3A'),
    is_active: true,
    created_at: '2025-01-10T10:15:00Z',
  },
  {
    user_id: 'USR_FAC_02',
    usn_or_emp_id: 'EMP-FAC-102',
    name: 'Dr. Vasudeva Pai',
    email: 'vasudeva.pai@sode-edu.in',
    role: 'FACULTY',
    department: 'Electronics and Communication Engineering',
    year_of_study: null,
    photo_url: createAvatarSvg('Dr. Vasudeva Pai', '#751732'),
    is_active: true,
    created_at: '2025-01-12T11:30:00Z',
  },
  {
    user_id: 'USR_FAC_03',
    usn_or_emp_id: 'EMP-FAC-103',
    name: 'Prof. Sowmya Bhat',
    email: 'sowmya.bhat@sode-edu.in',
    role: 'FACULTY',
    department: 'Mechanical Engineering',
    year_of_study: null,
    photo_url: createAvatarSvg('Prof. Sowmya Bhat', '#B8284C'),
    is_active: true,
    created_at: '2025-01-15T14:20:00Z',
  },

  // 15 Students spread across different departments
  {
    user_id: 'USR_STU_01',
    usn_or_emp_id: '4SU22CS001',
    name: 'Ananya Rao',
    email: 'student@sode-edu.in', // Primary demo student
    role: 'STUDENT',
    department: 'Computer Science and Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Ananya Rao', '#2E7D32'),
    is_active: true,
    created_at: '2025-02-01T08:30:00Z',
  },
  {
    user_id: 'USR_STU_02',
    usn_or_emp_id: '4SU22ME014',
    name: 'Karthik S. Bhat',
    email: 'karthik.4su22me014@sode-edu.in',
    role: 'STUDENT',
    department: 'Mechanical Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Karthik Bhat', '#0B2545'),
    is_active: true,
    created_at: '2025-02-01T08:45:00Z',
  },
  {
    user_id: 'USR_STU_03',
    usn_or_emp_id: '4SU22IS028',
    name: 'Shreya Acharya',
    email: 'shreya.4su22is028@sode-edu.in',
    role: 'STUDENT',
    department: 'Information Science and Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Shreya Acharya', '#D24262'),
    is_active: true,
    created_at: '2025-02-02T09:10:00Z',
  },
  {
    user_id: 'USR_STU_04',
    usn_or_emp_id: '4SU23EC005',
    name: 'Prathik Nayak',
    email: 'prathik.4su23ec005@sode-edu.in',
    role: 'STUDENT',
    department: 'Electronics and Communication Engineering',
    year_of_study: 2,
    photo_url: createAvatarSvg('Prathik Nayak', '#3D0716'),
    is_active: true,
    created_at: '2025-02-03T11:00:00Z',
  },
  {
    user_id: 'USR_STU_05',
    usn_or_emp_id: '4SU23CV019',
    name: 'Mohammed Zaid',
    email: 'zaid.4su23cv019@sode-edu.in',
    role: 'STUDENT',
    department: 'Civil Engineering',
    year_of_study: 2,
    photo_url: createAvatarSvg('Mohammed Zaid', '#166534'),
    is_active: true,
    created_at: '2025-02-04T12:00:00Z',
  },
  {
    user_id: 'USR_STU_06',
    usn_or_emp_id: '4SU21EE003',
    name: 'Sneha Hegde',
    email: 'sneha.4su21ee003@sode-edu.in',
    role: 'STUDENT',
    department: 'Electrical and Electronics Engineering',
    year_of_study: 4,
    photo_url: createAvatarSvg('Sneha Hegde', '#8B1A3A'),
    is_active: true,
    created_at: '2025-02-04T13:30:00Z',
  },
  {
    user_id: 'USR_STU_07',
    usn_or_emp_id: '4SU21AD015',
    name: 'Rahul Shetty',
    email: 'rahul.4su21ad015@sode-edu.in',
    role: 'STUDENT',
    department: 'Artificial Intelligence and Data Science',
    year_of_study: 4,
    photo_url: createAvatarSvg('Rahul Shetty', '#0B2545'),
    is_active: true,
    created_at: '2025-02-05T14:15:00Z',
  },
  {
    user_id: 'USR_STU_08',
    usn_or_emp_id: '4SU24MB002',
    name: 'Pooja Marathe',
    email: 'pooja.4su24mb002@sode-edu.in',
    role: 'STUDENT',
    department: 'Master of Business Administration (MBA)',
    year_of_study: 1,
    photo_url: createAvatarSvg('Pooja Marathe', '#B8860B'),
    is_active: true,
    created_at: '2025-02-06T15:20:00Z',
  },
  {
    user_id: 'USR_STU_09',
    usn_or_emp_id: '4SU24MC018',
    name: 'Varun Shenoy',
    email: 'varun.4su24mc018@sode-edu.in',
    role: 'STUDENT',
    department: 'Master of Computer Applications (MCA)',
    year_of_study: 1,
    photo_url: createAvatarSvg('Varun Shenoy', '#5C1227'),
    is_active: true,
    created_at: '2025-02-07T16:00:00Z',
  },
  {
    user_id: 'USR_STU_10',
    usn_or_emp_id: '4SU22CS045',
    name: 'Gowri Shankar',
    email: 'gowri.4su22cs045@sode-edu.in',
    role: 'STUDENT',
    department: 'Computer Science and Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Gowri Shankar', '#1E3A8A'),
    is_active: true,
    created_at: '2025-02-08T09:40:00Z',
  },
  {
    user_id: 'USR_STU_11',
    usn_or_emp_id: '4SU24BS062',
    name: 'Tanvi Kamath',
    email: 'tanvi.4su24bs062@sode-edu.in',
    role: 'STUDENT',
    department: 'Basic Sciences and Humanities',
    year_of_study: 1,
    photo_url: createAvatarSvg('Tanvi Kamath', '#991B1B'),
    is_active: true,
    created_at: '2025-02-08T10:10:00Z',
  },
  {
    user_id: 'USR_STU_12',
    usn_or_emp_id: '4SU23EC011',
    name: 'Aditya Kudva',
    email: 'aditya.4su23ec011@sode-edu.in',
    role: 'STUDENT',
    department: 'Electronics and Communication Engineering',
    year_of_study: 2,
    photo_url: createAvatarSvg('Aditya Kudva', '#4338CA'),
    is_active: true,
    created_at: '2025-02-09T11:25:00Z',
  },
  {
    user_id: 'USR_STU_13',
    usn_or_emp_id: '4SU23IS030',
    name: 'Meghana Upadhyaya',
    email: 'meghana.4su23is030@sode-edu.in',
    role: 'STUDENT',
    department: 'Information Science and Engineering',
    year_of_study: 2,
    photo_url: createAvatarSvg('Meghana Upadhyaya', '#065F46'),
    is_active: true,
    created_at: '2025-02-10T12:00:00Z',
  },
  {
    user_id: 'USR_STU_14',
    usn_or_emp_id: '4SU22ME033',
    name: 'Nikhil R. Prabhu',
    email: 'nikhil.4su22me033@sode-edu.in',
    role: 'STUDENT',
    department: 'Mechanical Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Nikhil Prabhu', '#374151'),
    is_active: true,
    created_at: '2025-02-11T13:40:00Z',
  },
  {
    user_id: 'USR_STU_15',
    usn_or_emp_id: '4SU21CV022',
    name: 'Divya K. Shetty',
    email: 'divya.4su21cv022@sode-edu.in',
    role: 'STUDENT',
    department: 'Civil Engineering',
    year_of_study: 4,
    photo_url: createAvatarSvg('Divya Shetty', '#6B21A8'),
    is_active: true,
    created_at: '2025-02-12T14:30:00Z',
  },
  {
    user_id: 'USR_STU_16',
    usn_or_emp_id: '4SU22CS056',
    name: 'Prajwal Acharya',
    email: 'prajwal.4su22cs056@sode-edu.in',
    role: 'STUDENT',
    department: 'Computer Science and Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Prajwal Acharya', '#0284C7'),
    is_active: true,
    created_at: '2025-02-13T10:00:00Z',
  },
  {
    user_id: 'USR_STU_17',
    usn_or_emp_id: '4SU22EC042',
    name: 'Rakshitha Rao',
    email: 'rakshitha.4su22ec042@sode-edu.in',
    role: 'STUDENT',
    department: 'Electronics and Communication Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Rakshitha Rao', '#D97706'),
    is_active: true,
    created_at: '2025-02-13T11:15:00Z',
  },
  {
    user_id: 'USR_STU_18',
    usn_or_emp_id: '4SU21AD028',
    name: 'Ashwin Nayak',
    email: 'ashwin.4su21ad028@sode-edu.in',
    role: 'STUDENT',
    department: 'Artificial Intelligence and Data Science',
    year_of_study: 4,
    photo_url: createAvatarSvg('Ashwin Nayak', '#059669'),
    is_active: true,
    created_at: '2025-02-14T09:30:00Z',
  },
  {
    user_id: 'USR_STU_19',
    usn_or_emp_id: '4SU23IS015',
    name: 'Disha Kamath',
    email: 'disha.4su23is015@sode-edu.in',
    role: 'STUDENT',
    department: 'Information Science and Engineering',
    year_of_study: 2,
    photo_url: createAvatarSvg('Disha Kamath', '#7C3AED'),
    is_active: true,
    created_at: '2025-02-14T14:45:00Z',
  },
  {
    user_id: 'USR_STU_20',
    usn_or_emp_id: '4SU22ME049',
    name: 'Suhas Shetty',
    email: 'suhas.4su22me049@sode-edu.in',
    role: 'STUDENT',
    department: 'Mechanical Engineering',
    year_of_study: 3,
    photo_url: createAvatarSvg('Suhas Shetty', '#DC2626'),
    is_active: true,
    created_at: '2025-02-15T08:20:00Z',
  },
];

// Helper to assemble 40 achievements
const achievementTemplates = [
  // Verified achievements
  { title: 'Smart India Hackathon 2024 Winner', category: 'Technical', level: 'National', position: 'First', desc: 'Developed an AI-driven agricultural distress monitoring platform in SIH Senior Hardware edition.' },
  { title: 'VTU State Level Badminton Tournament', category: 'Sports', level: 'State', position: 'Second', desc: 'Represented SMVITM team in VTU Inter-Collegiate Single & Doubles Championship.' },
  { title: 'AWS Certified Machine Learning Specialty', category: 'Certification', level: 'International', position: 'Elite Distinction', desc: 'Scored 920/1000 in AWS Machine Learning Specialty credential exam.' },
  { title: 'AICTE Chhatra Vishwakarma Award', category: 'Technical', level: 'National', position: 'First', desc: 'Designed IoT + Computer Vision marine ecosystem sentinel for coastal Karnataka.' },
  { title: 'Inter-Collegiate Classical Hindustani Music', category: 'Cultural', level: 'State', position: 'First', desc: 'Secured Gold Medal at Yuva Utsav Karnataka collegiate cultural fest.' },
  { title: 'Samsung PRISM Research Internship', category: 'Internship', level: 'National', position: 'Excellence Award', desc: '6-month research internship building TinyML object detection on edge silicon.' },
  { title: 'IEEE International Conference Paper Award', category: 'Academic', level: 'International', position: 'Best Paper', desc: 'Published "Federated Edge Learning for Rural Healthcare Diagnostics" at IEEE DISCOVER.' },
  { title: 'VTU Athletic Meet 200m Sprint', category: 'Sports', level: 'State', position: 'Third', desc: 'Won bronze medal in VTU State Athletic championship held at Belagavi.' },
  { title: 'Google Cloud Professional Data Engineer', category: 'Certification', level: 'International', position: 'Certified', desc: 'Validated enterprise BigQuery, Dataflow, and Vertex AI architecture competencies.' },
  { title: 'Anveshana National Science Engineering Fair', category: 'Technical', level: 'National', position: 'Second', desc: 'Mentored rural high school team alongside developing smart assistive cane.' },
  { title: 'Intel GenAI Hackathon 2024', category: 'Technical', level: 'National', position: 'First', desc: 'Implemented multilingual Kannada LLM agent for rural banking services.' },
  { title: 'VTU Table Tennis Zonal Championship', category: 'Sports', level: 'College', position: 'First', desc: 'Captained the department sports contingent to zonal victory.' },
  { title: 'NPTEL Elite + Gold in Deep Learning', category: 'Certification', level: 'National', position: 'Top 1%', desc: 'Secured 95% consolidated score in IIT Madras 12-week course.' },
  { title: 'Infosys Springboard Internship', category: 'Internship', level: 'National', position: 'Best Project', desc: 'Built end-to-end telemetry analytics pipeline with React and Apache Kafka.' },
  { title: 'State Level Debate & Elocution', category: 'Cultural', level: 'State', position: 'Second', desc: 'Addressed "Ethics and Governance in Autonomous Weapons Systems" with commendation.' },
  { title: 'KSCST 47th Student Project Programme', category: 'Technical', level: 'State', position: 'Best Project of the Year', desc: 'Sanctioned and awarded state honor for smart water filtration system.' },
  { title: 'Kaggle Grandmaster Community Sprint', category: 'Technical', level: 'International', position: 'Rank 12', desc: 'Computer vision segmentation challenge on satellite mangrove mapping.' },
  { title: 'NVIDIA Certified Associate: Generative AI', category: 'Certification', level: 'International', position: 'Pass with Distinction', desc: 'Demonstrated mastery in transformer architectures and prompt tuning.' },
  { title: 'Inter-University Street Play / Skit', category: 'Cultural', level: 'State', position: 'First', desc: 'Dramatized cyber-safety awareness for elderly citizens.' },
  { title: 'IISc Summer Research Fellowship', category: 'Internship', level: 'National', position: 'Fellow', desc: 'Computational neuroscience modeling at Centre for Brain Research.' },

  // Pending achievements (active verification queue)
  { title: 'HackFest 2025 NITK Surathkal', category: 'Technical', level: 'National', position: 'Second', desc: '36-hour hackathon project: Automated drone crop spray pathfinder.' },
  { title: 'VTU Inter-Collegiate Chess Tournament', category: 'Sports', level: 'State', position: 'Fourth', desc: 'Secured board prize in VTU central zone tournament.' },
  { title: 'Microsoft Certified: Azure AI Fundamentals', category: 'Certification', level: 'International', position: 'Certified', desc: 'Earned AI-900 credential for cognitive services implementation.' },
  { title: 'Paper on Kannada Speech Emotion Recognition', category: 'Academic', level: 'National', position: 'Oral Presentation', desc: 'Presented findings at National Conference on Emerging AI Frontiers.' },
  { title: 'National Level Hackathon By IEEE Mangalore', category: 'Technical', level: 'National', position: 'Third', desc: 'Built privacy-first distributed medical image classification.' },
  { title: 'Karnataka State Level Drawing & Canvas Art', category: 'Cultural', level: 'State', position: 'Consolation', desc: 'Theme: Coastal Karnataka Heritage & Modern Digital Renaissance.' },
  { title: 'Bosch Engineering Project Internship', category: 'Internship', level: 'National', position: 'Completed', desc: 'Implemented CAN-bus anomaly detection heuristics using LSTM.' },
  { title: 'VTU Yoga Competition 2024', category: 'Sports', level: 'State', position: 'Participation', desc: 'Represented college in Asana and artistic yoga routine.' },
  { title: 'TensorFlow Developer Certificate', category: 'Certification', level: 'International', position: 'Cleared', desc: 'Demonstrated TensorFlow model construction, CNNs, and NLP sequences.' },
  { title: 'Model United Nations (MUN) Udupi', category: 'Cultural', level: 'College', position: 'Special Mention', desc: 'Delegate representing UNESCO on digital divide mitigation.' },

  // Rejected achievements (for student re-submit workflow)
  { title: 'Coursera Python for Everybody Certificate', category: 'Certification', level: 'College', position: 'Certificate of Completion', desc: 'Introduction to Python programming course online.' },
  { title: 'Annual College Sports Day 100m Race', category: 'Sports', level: 'College', position: 'Participation', desc: 'Participated in college sports day sprint heat.' },
  { title: 'Internal Department Coding Quiz', category: 'Technical', level: 'College', position: 'Participation', desc: 'Online multiple-choice round on C programming concepts.' },
  { title: 'Webinar on Future of Autonomous Vehicles', category: 'Academic', level: 'College', position: 'Attendee', desc: 'Attended a 1-hour guest lecture online.' },
  { title: 'Cultural Fest Group Dance', category: 'Cultural', level: 'College', position: 'Participant', desc: 'Group performance in SMVITM annual fest Varnotsava.' },

  // More verified & pending to comfortably cross 40 items
  { title: 'DevJams 2024 VIT Vellore Hackathon', category: 'Technical', level: 'National', position: 'Third', desc: 'Built real-time sign language interpreter using Mediapipe and WebSockets.' },
  { title: 'Tata Crucible Campus Quiz Regional Finalist', category: 'Academic', level: 'State', position: 'Finalist', desc: 'Competed among top 8 collegiate teams across coastal Karnataka.' },
  { title: 'Google Summer of Code (GSoC) 2024 Contributor', category: 'Internship', level: 'International', position: 'Selected Contributor', desc: 'Contributed 3 modules to open-source Python scientific visualization stack.' },
  { title: 'VTU Swimming Freestyle 50m Sprint', category: 'Sports', level: 'State', position: 'Second', desc: 'Silver medalist at VTU Inter-Collegiate aquatic championship.' },
  { title: 'NPTEL Elite in Cloud Computing', category: 'Certification', level: 'National', position: 'Elite', desc: '8-week course offered by IIT Kharagpur.' },
  { title: 'Kavita Samelana State Level Poetry Recitation', category: 'Cultural', level: 'State', position: 'First', desc: 'Penned and recited original poem in Kannada on technological alienation.' },
  { title: 'AICTE IDEA Lab Ideation Challenge', category: 'Technical', level: 'College', position: 'First', desc: 'Prototyped 3D-printed prosthetic grip for rehabilitation clinic.' }
];

const baseAchievements = achievementTemplates.map((item, idx) => {
  const student = INITIAL_USERS.filter(u => u.role === 'STUDENT')[idx % 15];
  let status = 'Verified';
  if (idx >= 20 && idx < 30) status = 'Pending';
  else if (idx >= 30 && idx < 35) status = 'Rejected';
  else status = 'Verified';

  const achievementId = `ACH_2025_${String(idx + 1).padStart(3, '0')}`;
  const achievementDate = `2024-${String((idx % 12) + 1).padStart(2, '0')}-${String((idx % 25) + 1).padStart(2, '0')}`;
  const submittedAt = `2025-01-${String((idx % 28) + 1).padStart(2, '0')}T10:00:00Z`;

  return {
    achievement_id: achievementId,
    type: 'Individual',
    team_name: '',
    uploaded_by: student.user_id,
    student_id: student.user_id,
    student_name: student.name,
    student_usn: student.usn_or_emp_id,
    student_dept: student.department,
    student_photo: student.photo_url,
    members: [
      {
        user_id: student.user_id,
        name: student.name,
        usn: student.usn_or_emp_id,
        department: student.department,
        photo_url: student.photo_url,
        is_lead: true,
      },
    ],
    event_photo_url: null,
    additional_picture_urls: [],
    category: item.category,
    title: item.title,
    description: item.desc,
    level: item.level,
    position: item.position,
    achievement_date: achievementDate,
    certificate_url: createCertificateSvg(student.name, item.title, item.category, item.position, achievementDate),
    certificate_urls: [
      createCertificateSvg(student.name, item.title, item.category, item.position, achievementDate),
    ],
    certificate_name: `${item.title.replace(/[^a-zA-Z0-9]/g, '_')}_Certificate.png`,
    status: status,
    submitted_at: submittedAt,
  };
});

export const INITIAL_TEAM_ACHIEVEMENTS = [
  {
    achievement_id: 'ACH_TEAM_001',
    type: 'Team',
    team_name: 'Team AgroBots',
    uploaded_by: 'USR_STU_01',
    student_id: 'USR_STU_01',
    student_name: 'Ananya Rao',
    student_usn: '4SU22CS001',
    student_dept: 'Computer Science and Engineering',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_01')?.photo_url || createAvatarSvg('Ananya Rao', '#2E7D32'),
    members: [
      {
        user_id: 'USR_STU_01',
        name: 'Ananya Rao',
        usn: '4SU22CS001',
        department: 'Computer Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_01')?.photo_url || createAvatarSvg('Ananya Rao', '#2E7D32'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_02',
        name: 'Karthik S. Bhat',
        usn: '4SU22ME014',
        department: 'Mechanical Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_02')?.photo_url || createAvatarSvg('Karthik Bhat', '#0B2545'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_04',
        name: 'Prathik Nayak',
        usn: '4SU23EC005',
        department: 'Electronics and Communication Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_04')?.photo_url || createAvatarSvg('Prathik Nayak', '#3D0716'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_07',
        name: 'Rahul Shetty',
        usn: '4SU21AD015',
        department: 'Artificial Intelligence and Data Science',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_07')?.photo_url || createAvatarSvg('Rahul Shetty', '#0B2545'),
        is_lead: false,
      },
    ],
    category: 'Technical',
    title: 'Smart India Hackathon Senior Hardware Grand Finale',
    description: 'Multidisciplinary 4-student engineering team built an AIoT coastal agriculture distress prediction and automated irrigation drone system.',
    level: 'National',
    position: 'First',
    achievement_date: '2024-11-20',
    certificate_url: createCertificateSvg('Team AgroBots', 'Smart India Hackathon Senior Hardware Grand Finale', 'Technical', 'First', '2024-11-20'),
    certificate_urls: [
      createCertificateSvg('Ananya Rao (Lead)', 'Smart India Hackathon Senior Hardware Grand Finale', 'Technical', 'First', '2024-11-20'),
      createCertificateSvg('Karthik S. Bhat', 'Smart India Hackathon Senior Hardware Grand Finale', 'Technical', 'First', '2024-11-20'),
      createCertificateSvg('Prathik Nayak', 'Smart India Hackathon Senior Hardware Grand Finale', 'Technical', 'First', '2024-11-20'),
      createCertificateSvg('Rahul Shetty', 'Smart India Hackathon Senior Hardware Grand Finale', 'Technical', 'First', '2024-11-20'),
    ],
    certificate_name: 'SIH_2024_Hardware_Winner_Certificate.png',
    event_photo_url: createEventPhotoSvg('Smart India Hackathon 2024', 'National Grand Finale 1st Prize Award Ceremony'),
    additional_picture_urls: [
      createEventPhotoSvg('Smart India Hackathon 2024', 'National Grand Finale 1st Prize Award Ceremony', ['#1E293B', '#0F172A']),
      createEventPhotoSvg('SIH Hardware Prototype Demo', 'Automated Irrigation Drone Live Demonstration', ['#064E3B', '#022C22']),
      createEventPhotoSvg('Ministry of Education Felicitation', 'Team AgroBots Official Felicitation on Stage', ['#3B0764', '#1E1B4B']),
    ],
    status: 'Verified',
    submitted_at: '2024-11-22T09:30:00Z',
  },
  {
    achievement_id: 'ACH_TEAM_002',
    type: 'Team',
    team_name: 'MechaWarriors',
    uploaded_by: 'USR_STU_02',
    student_id: 'USR_STU_02',
    student_name: 'Karthik S. Bhat',
    student_usn: '4SU22ME014',
    student_dept: 'Mechanical Engineering',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_02')?.photo_url || createAvatarSvg('Karthik Bhat', '#0B2545'),
    members: [
      {
        user_id: 'USR_STU_02',
        name: 'Karthik S. Bhat',
        usn: '4SU22ME014',
        department: 'Mechanical Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_02')?.photo_url || createAvatarSvg('Karthik Bhat', '#0B2545'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_14',
        name: 'Nikhil R. Prabhu',
        usn: '4SU22ME033',
        department: 'Mechanical Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_14')?.photo_url || createAvatarSvg('Nikhil Prabhu', '#374151'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_20',
        name: 'Suhas Shetty',
        usn: '4SU22ME049',
        department: 'Mechanical Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_20')?.photo_url || createAvatarSvg('Suhas Shetty', '#DC2626'),
        is_lead: false,
      },
    ],
    category: 'Technical',
    title: 'VTU State Level Robowars Combat Championship',
    description: 'Fabricated 60kg pneumatic weapon combat robot securing state championship among 48 engineering colleges.',
    level: 'State',
    position: 'First',
    achievement_date: '2024-10-15',
    certificate_url: createCertificateSvg('MechaWarriors', 'VTU State Level Robowars Combat Championship', 'Technical', 'First', '2024-10-15'),
    certificate_urls: [
      createCertificateSvg('Karthik S. Bhat (Lead)', 'VTU State Level Robowars Combat Championship', 'Technical', 'First', '2024-10-15'),
      createCertificateSvg('Nikhil R. Prabhu', 'VTU State Level Robowars Combat Championship', 'Technical', 'First', '2024-10-15'),
      createCertificateSvg('Suhas Shetty', 'VTU State Level Robowars Combat Championship', 'Technical', 'First', '2024-10-15'),
    ],
    certificate_name: 'VTU_Robowars_Gold_Certificate.png',
    event_photo_url: createEventPhotoSvg('VTU Robowars Combat 2024', 'State Champions Gold Trophy Felicitation'),
    additional_picture_urls: [
      createEventPhotoSvg('VTU Robowars Combat 2024', 'State Champions Gold Trophy Felicitation', ['#7F1D1D', '#450A0A']),
      createEventPhotoSvg('Robowars Combat Arena', '60kg Pneumatic Weapon Bot in Action', ['#1E293B', '#0F172A']),
    ],
    status: 'Verified',
    submitted_at: '2024-10-18T11:00:00Z',
  },
  {
    achievement_id: 'ACH_TEAM_003',
    type: 'Team',
    team_name: 'CosmoData Squad',
    uploaded_by: 'USR_STU_07',
    student_id: 'USR_STU_07',
    student_name: 'Rahul Shetty',
    student_usn: '4SU21AD015',
    student_dept: 'Artificial Intelligence and Data Science',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_07')?.photo_url || createAvatarSvg('Rahul Shetty', '#0B2545'),
    members: [
      {
        user_id: 'USR_STU_07',
        name: 'Rahul Shetty',
        usn: '4SU21AD015',
        department: 'Artificial Intelligence and Data Science',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_07')?.photo_url || createAvatarSvg('Rahul Shetty', '#0B2545'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_01',
        name: 'Ananya Rao',
        usn: '4SU22CS001',
        department: 'Computer Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_01')?.photo_url || createAvatarSvg('Ananya Rao', '#2E7D32'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_18',
        name: 'Ashwin Nayak',
        usn: '4SU21AD028',
        department: 'Artificial Intelligence and Data Science',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_18')?.photo_url || createAvatarSvg('Ashwin Nayak', '#059669'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_03',
        name: 'Shreya Acharya',
        usn: '4SU22IS028',
        department: 'Information Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_03')?.photo_url || createAvatarSvg('Shreya Acharya', '#D24262'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_10',
        name: 'Gowri Shankar',
        usn: '4SU22CS045',
        department: 'Computer Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_10')?.photo_url || createAvatarSvg('Gowri Shankar', '#1E3A8A'),
        is_lead: false,
      },
    ],
    category: 'Technical',
    title: 'NASA International Space Apps Challenge',
    description: 'Developed an interactive exoplanet habitable zone climate simulator using JWST transmission spectroscopy data.',
    level: 'International',
    position: 'First',
    achievement_date: '2024-10-06',
    certificate_url: createCertificateSvg('CosmoData Squad', 'NASA International Space Apps Challenge', 'Technical', 'First', '2024-10-06'),
    certificate_urls: [
      createCertificateSvg('Rahul Shetty (Lead)', 'NASA International Space Apps Challenge', 'Technical', 'First', '2024-10-06'),
      createCertificateSvg('Ananya Rao', 'NASA International Space Apps Challenge', 'Technical', 'First', '2024-10-06'),
      createCertificateSvg('Ashwin Nayak', 'NASA International Space Apps Challenge', 'Technical', 'First', '2024-10-06'),
      createCertificateSvg('Shreya Acharya', 'NASA International Space Apps Challenge', 'Technical', 'First', '2024-10-06'),
    ],
    certificate_name: 'NASA_SpaceApps_GlobalNominee.png',
    event_photo_url: createEventPhotoSvg('NASA Space Apps Challenge 2024', 'International Global Finalists Felicitation'),
    additional_picture_urls: [
      createEventPhotoSvg('NASA Space Apps Challenge 2024', 'International Global Finalists Felicitation', ['#0F172A', '#1E1B4B']),
      createEventPhotoSvg('Space Apps Hackathon Team Booth', 'Exoplanet Simulation JWST Display', ['#1E3A8A', '#0B2545']),
    ],
    status: 'Verified',
    submitted_at: '2024-10-09T14:15:00Z',
  },
  {
    achievement_id: 'ACH_TEAM_004',
    type: 'Team',
    team_name: 'GreenSentinel IoT',
    uploaded_by: 'USR_STU_04',
    student_id: 'USR_STU_04',
    student_name: 'Prathik Nayak',
    student_usn: '4SU23EC005',
    student_dept: 'Electronics and Communication Engineering',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_04')?.photo_url || createAvatarSvg('Prathik Nayak', '#3D0716'),
    members: [
      {
        user_id: 'USR_STU_04',
        name: 'Prathik Nayak',
        usn: '4SU23EC005',
        department: 'Electronics and Communication Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_04')?.photo_url || createAvatarSvg('Prathik Nayak', '#3D0716'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_12',
        name: 'Aditya Kudva',
        usn: '4SU23EC011',
        department: 'Electronics and Communication Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_12')?.photo_url || createAvatarSvg('Aditya Kudva', '#4338CA'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_17',
        name: 'Rakshitha Rao',
        usn: '4SU22EC042',
        department: 'Electronics and Communication Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_17')?.photo_url || createAvatarSvg('Rakshitha Rao', '#D97706'),
        is_lead: false,
      },
    ],
    category: 'Technical',
    title: 'AICTE Chhatra Vishwakarma Regional Exhibition',
    description: 'Solar powered ultra-low cost marine water quality buoy network deployed across Kaup coastal belt.',
    level: 'National',
    position: 'First',
    achievement_date: '2024-12-05',
    certificate_url: createCertificateSvg('GreenSentinel IoT', 'AICTE Chhatra Vishwakarma Regional Exhibition', 'Technical', 'First', '2024-12-05'),
    certificate_urls: [
      createCertificateSvg('Prathik Nayak (Lead)', 'AICTE Chhatra Vishwakarma Regional Exhibition', 'Technical', 'First', '2024-12-05'),
      createCertificateSvg('Aditya Kudva', 'AICTE Chhatra Vishwakarma Regional Exhibition', 'Technical', 'First', '2024-12-05'),
      createCertificateSvg('Rakshitha Rao', 'AICTE Chhatra Vishwakarma Regional Exhibition', 'Technical', 'First', '2024-12-05'),
    ],
    certificate_name: 'AICTE_Regional_Exhibit_Award.png',
    event_photo_url: createEventPhotoSvg('AICTE Vishwakarma Regional Expo', 'Regional First Prize Trophy Presentation', ['#164E63', '#083344']),
    additional_picture_urls: [
      createEventPhotoSvg('AICTE Vishwakarma Regional Expo', 'Regional First Prize Trophy Presentation', ['#164E63', '#083344']),
    ],
    status: 'Pending',
    submitted_at: '2024-12-08T10:20:00Z',
  },
  {
    achievement_id: 'ACH_TEAM_005',
    type: 'Team',
    team_name: 'RangaSMVITM Troupe',
    uploaded_by: 'USR_STU_03',
    student_id: 'USR_STU_03',
    student_name: 'Shreya Acharya',
    student_usn: '4SU22IS028',
    student_dept: 'Information Science and Engineering',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_03')?.photo_url || createAvatarSvg('Shreya Acharya', '#D24262'),
    members: [
      {
        user_id: 'USR_STU_03',
        name: 'Shreya Acharya',
        usn: '4SU22IS028',
        department: 'Information Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_03')?.photo_url || createAvatarSvg('Shreya Acharya', '#D24262'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_06',
        name: 'Sneha Hegde',
        usn: '4SU21EE003',
        department: 'Electrical and Electronics Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_06')?.photo_url || createAvatarSvg('Sneha Hegde', '#8B1A3A'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_11',
        name: 'Tanvi Kamath',
        usn: '4SU24BS062',
        department: 'Basic Sciences and Humanities',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_11')?.photo_url || createAvatarSvg('Tanvi Kamath', '#991B1B'),
        is_lead: false,
      },
      {
        user_id: 'USR_STU_13',
        name: 'Meghana Upadhyaya',
        usn: '4SU23IS030',
        department: 'Information Science and Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_13')?.photo_url || createAvatarSvg('Meghana Upadhyaya', '#065F46'),
        is_lead: false,
      },
    ],
    category: 'Cultural',
    title: 'Inter-Collegiate Street Play & Drama Festival',
    description: 'Created and staged 25-minute original Kannada street play on cyber safety awareness for senior citizens.',
    level: 'State',
    position: 'First',
    achievement_date: '2024-11-28',
    certificate_url: createCertificateSvg('RangaSMVITM Troupe', 'Inter-Collegiate Street Play & Drama Festival', 'Cultural', 'First', '2024-11-28'),
    certificate_urls: [
      createCertificateSvg('Shreya Acharya (Lead)', 'Inter-Collegiate Street Play & Drama Festival', 'Cultural', 'First', '2024-11-28'),
      createCertificateSvg('Sneha Hegde', 'Inter-Collegiate Street Play & Drama Festival', 'Cultural', 'First', '2024-11-28'),
    ],
    certificate_name: 'Street_Play_First_Prize_Certificate.png',
    event_photo_url: null,
    additional_picture_urls: [],
    status: 'Pending',
    submitted_at: '2024-12-01T15:00:00Z',
  },
  {
    achievement_id: 'ACH_TEAM_006',
    type: 'Team',
    team_name: 'EcoPower Innovators',
    uploaded_by: 'USR_STU_05',
    student_id: 'USR_STU_05',
    student_name: 'Mohammed Zaid',
    student_usn: '4SU23CV019',
    student_dept: 'Civil Engineering',
    student_photo: INITIAL_USERS.find(u => u.user_id === 'USR_STU_05')?.photo_url || createAvatarSvg('Mohammed Zaid', '#166534'),
    members: [
      {
        user_id: 'USR_STU_05',
        name: 'Mohammed Zaid',
        usn: '4SU23CV019',
        department: 'Civil Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_05')?.photo_url || createAvatarSvg('Mohammed Zaid', '#166534'),
        is_lead: true,
      },
      {
        user_id: 'USR_STU_15',
        name: 'Divya K. Shetty',
        usn: '4SU21CV022',
        department: 'Civil Engineering',
        photo_url: INITIAL_USERS.find(u => u.user_id === 'USR_STU_15')?.photo_url || createAvatarSvg('Divya Shetty', '#6B21A8'),
        is_lead: false,
      },
    ],
    category: 'Technical',
    title: 'State Level Renewable Energy Expo',
    description: 'Constructed an eco-concrete permeable pavement test slab with integrated kinetic piezoelectric power generation.',
    level: 'State',
    position: 'Second',
    achievement_date: '2024-09-18',
    certificate_url: createCertificateSvg('EcoPower Innovators', 'State Level Renewable Energy Expo', 'Technical', 'Second', '2024-09-18'),
    certificate_urls: [
      createCertificateSvg('Mohammed Zaid (Lead)', 'State Level Renewable Energy Expo', 'Technical', 'Second', '2024-09-18'),
      createCertificateSvg('Divya K. Shetty', 'State Level Renewable Energy Expo', 'Technical', 'Second', '2024-09-18'),
    ],
    certificate_name: 'Renewable_Expo_Certificate.png',
    event_photo_url: null,
    additional_picture_urls: [],
    status: 'Rejected',
    submitted_at: '2024-09-20T12:00:00Z',
  },
];

export const INITIAL_ACHIEVEMENTS = [...baseAchievements, ...INITIAL_TEAM_ACHIEVEMENTS];

// Verifications for Verified and Rejected items
export const INITIAL_VERIFICATIONS = INITIAL_ACHIEVEMENTS.map(ach => {
  if (ach.status === 'Verified') {
    return {
      verification_id: `VER_${ach.achievement_id}`,
      achievement_id: ach.achievement_id,
      verified_by: 'USR_FAC_01',
      faculty_name: COORDINATOR_NAME,
      decision: 'Verified',
      remarks: 'Authentic certificate verified against official event records and organizer portal. Excellent achievement!',
      verified_at: '2025-02-05T15:30:00Z',
    };
  } else if (ach.status === 'Rejected') {
    return {
      verification_id: `VER_${ach.achievement_id}`,
      achievement_id: ach.achievement_id,
      verified_by: 'USR_FAC_02',
      faculty_name: 'Dr. Vasudeva Pai',
      decision: 'Rejected',
      remarks: 'Certificate image is incomplete or blurry. Please upload the official signed copy or verified e-credential with verification URL.',
      verified_at: '2025-02-06T11:00:00Z',
    };
  }
  return null;
}).filter(Boolean);

// Poster templates (6 category-based college-wide institutional styles)
export const INITIAL_POSTER_TEMPLATES = [
  {
    template_id: 'TMPL_01',
    category: 'Technical',
    template_name: 'Maroon & Gold Institutional Elegance',
    background_url: '',
    theme: {
      bgColor: '#FAF5F5',
      primaryColor: '#8B1A3A',
      accentColor: '#D4AF37',
      textColor: '#1A181B',
      cardBg: '#FFFFFF',
      badgeBg: '#8B1A3A',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 28,
      nameSize: 32,
      photoSize: 180,
      photoShape: 'circle',
      headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'HEARTY CONGRATULATIONS',
      eventPhoto: {
        enabled: true,
        x: 400,
        y: 650,
        width: 340,
        height: 180,
      },
    },
    is_active: true,
  },
  {
    template_id: 'TMPL_02',
    category: 'Sports',
    template_name: 'Vibrant Sports Champion Glory',
    background_url: '',
    theme: {
      bgColor: '#F0FDF4',
      primaryColor: '#166534',
      accentColor: '#EAB308',
      textColor: '#0F172A',
      cardBg: '#FFFFFF',
      badgeBg: '#15803D',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 28,
      nameSize: 34,
      photoSize: 190,
      photoShape: 'rounded',
      headerText: 'SMVITM SPORTS & ATHLETICS COUNCIL',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'VICTORY & PRIDE OF SMVITM',
    },
    is_active: true,
  },
  {
    template_id: 'TMPL_03',
    category: 'Certification',
    template_name: 'Tech Horizon & Global Credentials',
    background_url: '',
    theme: {
      bgColor: '#F8FAFC',
      primaryColor: '#0B2545',
      accentColor: '#8B1A3A',
      textColor: '#0F172A',
      cardBg: '#FFFFFF',
      badgeBg: '#0B2545',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 26,
      nameSize: 30,
      photoSize: 170,
      photoShape: 'circle',
      headerText: 'SMVITM CENTRE FOR GLOBAL CERTIFICATIONS',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'INDUSTRY BENCHMARK EXCELLENCE',
    },
    is_active: true,
  },
  {
    template_id: 'TMPL_04',
    category: 'Academic',
    template_name: 'Academic Laurels & Research Honor',
    background_url: '',
    theme: {
      bgColor: '#FFFBEB',
      primaryColor: '#78350F',
      accentColor: '#B45309',
      textColor: '#1C1917',
      cardBg: '#FFFFFF',
      badgeBg: '#8B1A3A',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 27,
      nameSize: 32,
      photoSize: 175,
      photoShape: 'rounded',
      headerText: 'SMVITM RESEARCH & ACADEMIC SCHOLARS',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'SALUTING ACADEMIC BRILLIANCE',
    },
    is_active: true,
  },
  {
    template_id: 'TMPL_05',
    category: 'Cultural',
    template_name: 'Varnotsava Cultural Panorama',
    background_url: '',
    theme: {
      bgColor: '#FAF5FF',
      primaryColor: '#6B21A8',
      accentColor: '#C00000',
      textColor: '#1E1B4B',
      cardBg: '#FFFFFF',
      badgeBg: '#8B1A3A',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 28,
      nameSize: 32,
      photoSize: 180,
      photoShape: 'circle',
      headerText: 'SMVITM CULTURAL WING - VARNOTSAVA',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'CREATIVE MASTERY CELEBRATION',
    },
    is_active: true,
  },
  {
    template_id: 'TMPL_06',
    category: 'Internship',
    template_name: 'Corporate & Research Internship Honors',
    background_url: '',
    theme: {
      bgColor: '#F1F5F9',
      primaryColor: '#0F172A',
      accentColor: '#D4AF37',
      textColor: '#0F172A',
      cardBg: '#FFFFFF',
      badgeBg: '#0F172A',
      badgeText: '#FFFFFF',
      fontHeading: 'Outfit',
      fontBody: 'Inter'
    },
    layout_config: {
      titleSize: 28,
      nameSize: 32,
      photoSize: 180,
      photoShape: 'rounded',
      headerText: 'SMVITM INDUSTRY INTERNSHIP & CAREER WING',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'PROFESSIONAL EXCELLENCE AWARD',
    },
    is_active: true,
  },
];

// Seed 10 generated posters for faculty studio
export const INITIAL_POSTERS = INITIAL_ACHIEVEMENTS.filter(a => a.status === 'Verified').slice(0, 10).map((ach, idx) => {
  const template = INITIAL_POSTER_TEMPLATES[idx % INITIAL_POSTER_TEMPLATES.length];
  return {
    poster_id: `PST_2025_${String(idx + 1).padStart(3, '0')}`,
    achievement_id: ach.achievement_id,
    template_id: template.template_id,
    generated_by: 'USR_FAC_01',
    faculty_name: COORDINATOR_NAME,
    edit_data: {
      headerText: template.layout_config.headerText,
      subHeaderText: template.layout_config.subHeaderText,
      congratsText: template.layout_config.congratsText,
      studentName: ach.student_name,
      studentUsn: ach.student_usn,
      department: ach.student_dept,
      title: ach.title,
      position: ach.position,
      level: ach.level,
      date: ach.achievement_date,
      photoUrl: ach.student_photo,
      primaryColor: template.theme.primaryColor,
      accentColor: template.theme.accentColor,
      bgColor: template.theme.bgColor,
      textColor: template.theme.textColor,
      photoX: 400,
      photoY: 260,
      photoScale: 1.0,
      fontFamily: template.theme.fontHeading,
    },
    poster_url: null, // Generated dynamically in canvas
    generated_at: `2025-02-${String(10 + idx).padStart(2, '0')}T14:00:00Z`,
    last_edited_at: `2025-02-${String(10 + idx).padStart(2, '0')}T16:30:00Z`,
  };
});

export const INITIAL_REPORT_LOGS = [
  {
    report_id: 'REP_2025_001',
    generated_by: 'USR_FAC_01',
    faculty_name: COORDINATOR_NAME,
    filters_used: {
      category: 'Technical',
      level: 'All',
      department: 'Computer Science and Engineering',
      year: '2024-2025',
      status: 'Verified',
    },
    format: 'PDF',
    record_count: 8,
    generated_at: '2025-02-14T11:20:00Z',
  },
  {
    report_id: 'REP_2025_002',
    generated_by: 'USR_FAC_02',
    faculty_name: 'Dr. Vasudeva Pai',
    filters_used: {
      category: 'All',
      level: 'National',
      department: 'All Departments',
      year: 'All',
      status: 'Verified',
    },
    format: 'Excel',
    record_count: 14,
    generated_at: '2025-02-15T15:45:00Z',
  },
  {
    report_id: 'REP_2025_003',
    generated_by: 'USR_FAC_01',
    faculty_name: COORDINATOR_NAME,
    filters_used: {
      category: 'Certification',
      level: 'International',
      department: 'Electronics and Communication Engineering',
      year: '2024-2025',
      status: 'Verified',
    },
    format: 'PDF',
    record_count: 6,
    generated_at: '2025-02-16T09:10:00Z',
  },
  {
    report_id: 'REP_2025_004',
    generated_by: 'USR_HOD_01',
    faculty_name: HOD_NAME,
    filters_used: {
      category: 'All',
      level: 'All',
      department: 'All Departments',
      year: '2024-2025',
      status: 'Verified',
    },
    format: 'PDF',
    record_count: 12,
    generated_at: '2025-02-18T10:30:00Z',
  },
];
