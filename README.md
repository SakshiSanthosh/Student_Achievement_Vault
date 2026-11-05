# Digital Student Achievement Vault
### Shri Madhwa Vadiraja Institute of Technology & Management (SMVITM), Bantakal, Udupi

A centralized, institutional web application designed for student achievement documentation, coordinator authentication, HOD reports, and live achievement poster generation.

---

## 🏛️ Project Architecture & Design System

The application strictly implements **client-side state management** with `localStorage` persistence and event-driven updates. No external databases, servers, or APIs are required.

### Brand Color Tokens
- **Primary Maroon**: `#8B1A3A` (Tailwind `maroon-700`)
- **Strong Red**: `#C00000` (Accent & Highlights)
- **Soft Grey Surface**: `#F4F1F1` (Background)
- **College Gold**: `#D4AF37`
- **College Navy**: `#0B2545`
- **Status Indicators**:
  - `Pending`: Amber (`#B8860B`)
  - `Verified`: Emerald Green (`#2E7D32`)
  - `Rejected`: Crimson Red (`#B00020`)

---

## 👥 Roles & Privilege Boundaries

| Role | Permissions & Functional Scope |
|------|--------------------------------|
| **STUDENT** | Registers with **MANDATORY profile photo**, uploads achievements + certificates, monitors approval status, views/downloads **only their own** certificates. **Zero poster access** (cannot view, create, or download posters). |
| **COORDINATOR** | The **only role** that verifies or rejects submissions with remarks, filters records, downloads certificates, generates accredited PDF/Excel reports, manages poster templates, and creates/edits/saves/downloads/shares live achievement posters. |
| **HOD** | View and download reports only. Filter achievements by year, department, category, level, and status; view read-only table with pagination and sorting, export to PDF/Excel, and view report download history. Zero verification, poster, user management, or record edit access. |
| **ADMIN** | **Only manages users** (create accounts, update departments/roles, toggle active/inactive status, reset passwords). Admin **cannot** verify achievements, **cannot** view posters, and **cannot** generate reports. |

---

## 🚀 Demo Logins (Role Selection & 1-Click Switcher)

The application provides persona access from the role-selection sign-in screen and the top navigation bar:

| Role | Demo Name | Email | Password |
|------|-----------|-------|----------|
| **STUDENT** | Ananya Rao (`4SU22CS001`) | `student@sode-edu.in` | `Password@123` |
| **COORDINATOR** | Dr. Renita Sharon Monis (`EMP-FAC-101`) | `coordinator@sode-edu.in` | `Password@123` |
| **HOD** | Dr. HOD Name (`EMP-HOD-001`) | `hod@sode-edu.in` | `Password@123` |
| **ADMIN** | Dr. Nagaraj Bhat (`EMP-ADM-001`) | `admin@sode-edu.in` | `Password@123` |

---

## 📂 Folder Map

```text
frontend/
├── public/                  # Public assets, favicon, logos
├── src/
│   ├── assets/              # Institutional emblems and SVGs
│   ├── components/
│   │   ├── common/          # StatusChip, ConfirmDialog, Skeleton, EmptyState, PhotoUpload, FileUpload, StatCard
│   │   ├── certificates/    # CertificateViewer (Image Zoom/Rotate & PDF embed)
│   │   ├── layout/          # Navbar, Sidebar, DashboardLayout, RoleGuard
│   │   ├── posters/         # PosterCanvas (HTML5 Canvas Live Editor & Exporter), SharePosterModal (Social Share Panel)
│   │   └── tables/          # DataTable (Sortable, Searchable, Paginated)
│   ├── context/
│   │   ├── AuthContext.jsx  # Session management & role state
│   │   └── ToastContext.jsx # Animated toast notification bus
│   ├── data/
│   │   └── mockData.js      # Students, faculty, admin, achievements, templates, posters
│   ├── pages/
│   │   ├── public/          # LandingPage, LoginPage, RegisterPage, ForgotPasswordPage, SharedPosterPage
│   │   ├── student/         # StudentDashboard, AddAchievementPage, MyAchievementsPage, StudentProfilePage
│   │   ├── faculty/         # FacultyDashboard, PendingVerificationsPage, AllRecordsPage, PosterStudioPage, PosterTemplatesPage, ReportsPage
│   │   ├── admin/           # AdminDashboard, ManageUsersPage
│   │   └── errors/          # ForbiddenPage (403), NotFoundPage (404), SessionExpiredPage
│   ├── routes/
│   │   └── AppRoutes.jsx    # Role-guarded route definitions + public shared-poster route
│   ├── services/
│   │   ├── storage.js       # LocalStorage wrapper & CustomEvent listener
│   │   ├── authService.js   # Mock auth, registration & password recovery
│   │   ├── userService.js   # Admin user management & profile updates
│   │   ├── achievementService.js # Submission, verification & re-submit lifecycle
│   │   ├── templateService.js    # Poster layout & category template CRUD
│   │   ├── posterService.js # Saved poster state & canvas data
│   │   ├── shareService.js  # Share link generation, caption builder, share history
│   │   └── reportService.js # Audit logging for generated reports
│   └── utils/
│       └── exportUtils.js   # jsPDF & SheetJS (xlsx) browser export engines
├── index.html
├── package.json
├── tailwind.config.js
└── vite.config.js
```

---

## 🛠️ Key Workflows

1. **Student Registration**:
   - Enforces valid VTU USN format (`4SU\d{2}[A-Z]{2}\d{3}`).
   - **MANDATORY profile photo** upload with drag-and-drop and live circular preview. Submission is blocked without the photo.
2. **Student 4-Step Achievement Submission Flow**:
   - **Step 1 (Participation Type)**: Choose between Individual ("I took part on my own") and Team ("We took part as a team").
   - **Step 2 (Upload Certificates & Team Details)**: Individual uploads 1 certificate. Team uploads up to 10 certificates, specifies optional Team Name, and searches/adds team members (2-10 students, with uploader as non-removable Team Lead). Automatic duplicate warning check. Combined OCR extraction across all certificates.
   - **Step 3 (Review Details & Additional Photos)**: Auto-filled, editable fields, confidence scores, side-by-side certificate gallery, and optional upload of up to 5 additional event/prize photos.
   - **Step 4 (Submit)**: Read-only summary, confirmation declaration, and submission creating ONE shared record for the entire team.
3. **Coordinator Verification Queue**:
   - Multi-certificate viewer with tabs and "Download all (ZIP)" button.
   - Side-by-side certificate inspection (zoom, rotate, download).
   - Mandatory remarks when rejecting.
4. **Coordinator "Generate Poster" Hub**:
   - Located in left navigation ("Generate Poster"). Lists all verified records in two organized tabs:
     - **Ready to generate**: Verified achievements awaiting poster creation with full search & filters (keyword, student name, USN, department, category, level, type, date range) and primary "Generate Poster" action.
     - **Generated**: Verified achievements with generated posters, displaying thumbnails, last generated date, and instant "Edit", "Download", and "Share" actions.
   - Live canvas editing with selectable photos (including student profile photo and up to 5 additional event photos).
   - Undo/Redo history stack and high-resolution export in PNG and PDF.
5. **Poster Sharing & Email Announcements**:
   - After saving, a **Share** button opens a panel with 8 targets: WhatsApp, LinkedIn, Facebook, X (Twitter), Instagram, Email, Copy Link, and More (native share).
   - Dedicated **Send by Email** form:
     - Pre-filled student recipient email chips (editable, add up to 20 recipients with regex validation).
     - Optional Cc field.
     - Pre-filled Subject and announcement message from caption.
     - High-res poster attachment preview card.
     - Options to include poster link and send a copy.
     - Demo mode notice: *"Demo mode: emails are not actually sent until the backend is connected."*
   - Public read-only shared poster page at `/share/poster/:posterId` — no login required.
6. **Re-submit Workflow**:
   - Rejected achievements display coordinator remarks to the student.
   - Student clicks **"Edit & Re-submit"**, uploads corrected certificate, and returns the record to `Pending` in the coordinator queue.

---

## ⚠️ Social Media Preview Cards (Open Graph)

> **NOTE**: Real social-media preview cards (link thumbnails with the poster image) require:
> 1. A **hosted poster image URL** (not a browser data-URI).
> 2. Server-rendered `<meta property="og:image">` tags on the `/share/poster/:id` page.
>
> Once a backend is connected, update `shareService.js → getShareLink()` to return the real hosted URL and serve proper OG tags from the server. The share UI will work without any changes.

---

## 💻 Running Locally

```bash
# 1. Navigate to the frontend directory
cd frontend

# 2. Install dependencies (if not already installed)
npm install

# 3. Run local development server
npm run dev

# 4. Build for production (clean exit code 0)
npm run build
```

---

## ☁️ Deployment on Vercel

1. Push this repository to GitHub or GitLab.
2. Import the repository into [Vercel](https://vercel.com).
3. Framework Preset: **Vite**.
4. Build Command: `npm run build`
5. Output Directory: `dist`
6. Click **Deploy**. Since all data resides in the client mock service layer with `localStorage`, the app is fully functional immediately upon deployment.

---


## ✅ Acceptance Criteria Completed

- [x] **Frontend Only**: No backend server, DB, or API calls. Pure browser state.
- [x] **Role Isolation**:
  - Student has zero poster access.
  - Coordinator is the only role that verifies/rejects and generates posters.
  - HOD only views and downloads filtered reports.
  - Admin only manages user accounts.
- [x] **Mandatory Registration Photo**: Submission blocked without identification photo.
- [x] **Poster Eligibility**: Posters can only be generated for Verified achievements.
- [x] **Poster Sharing**: Coordinator-only Share button with 8 social targets, auto-caption, share history, and public shared-poster page.
- [x] **All Screens**: Responsive, accessible, styled with institutional SMVITM branding.
- [x] **Build Verification**: `npm run build` runs with zero errors.
