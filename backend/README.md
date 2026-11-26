# Student Achievement Vault — Backend API

**Version:** 3.2.0 | **Stack:** Node.js · Express.js · Supabase PostgreSQL · Google Drive REST API

---

## Quick Start

```bash
# 1. Install dependencies
cd backend
npm install

# 2. Configure environment
cp .env.example .env
# → Fill in Supabase URL/keys and Google Drive credentials

# 3. Start development server (auto-reload)
npm run dev

# 4. Start production server
npm start
```

Health check: `GET http://localhost:5000/api/health`

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default: 5000) |
| `NODE_ENV` | No | `development` / `production` |
| `FRONTEND_URL` | Yes | CORS origin (e.g. `http://localhost:5173`) |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service-role secret (server-side only) |
| `GOOGLE_CLIENT_ID` | OAuth2 | Google OAuth2 client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth2 | Google OAuth2 client secret |
| `GOOGLE_REFRESH_TOKEN` | OAuth2 | OAuth2 refresh token |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | SA | Service Account email |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | SA | Service Account private key |
| `GOOGLE_DRIVE_CERTIFICATES_FOLDER_ID` | Yes | Drive folder for certificates |
| `GOOGLE_DRIVE_PHOTOS_FOLDER_ID` | Yes | Drive folder for profile photos |
| `GOOGLE_DRIVE_POSTERS_FOLDER_ID` | Yes | Drive folder for posters |
| `MAX_FILE_SIZE_BYTES` | No | Upload size limit (default: 10 MB) |

> [!NOTE] Use either OAuth2 OR Service Account credentials for Google Drive — not both.

---

## API Reference — `POST /api/v1/`

All routes except `/api/health` require `Authorization: Bearer <supabase_access_token>`.

### Auth — `/api/v1/auth`

| Method | Path | Roles | Description |
|---|---|---|---|
| POST | `/login` | Public | Email + password login |
| POST | `/register` | Public | Create Supabase Auth account |
| POST | `/claim` | Authenticated | Link Auth identity to existing student record (by USN) |
| GET | `/profile` | Authenticated | Get current user profile |
| POST | `/logout` | Authenticated | Invalidate session |

### Users — `/api/v1/users`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | Admin, HOD, Coordinator, Faculty | List users (filtered by role/dept) |
| GET | `/:id` | Authenticated | Get user by ID |
| POST | `/` | Admin | Create user |
| PUT | `/:id` | Admin | Update user |
| PATCH | `/:id/status` | Admin | Toggle active status |

### Achievements — `/api/v1/achievements`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | All | List (students see own; coordinators see assigned category) |
| POST | `/` | Student, Admin | Submit new achievement |
| GET | `/:id` | All | Get achievement details |
| PUT | `/:id` | Student, Admin | Edit Pending achievement (allowlisted fields) |
| POST | `/:id/resubmit` | Student, Admin | Resubmit Rejected achievement (creates new record) |

### Verification — `/api/v1/verification`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/pending` | Coordinator, Admin | Pending queue (Coordinator: own category only) |
| POST | `/:achievementId/decide` | Coordinator, Admin | Record Verified / Rejected decision (atomic RPC) |
| GET | `/:achievementId/history` | All | Verification history for an achievement |

### Teams — `/api/v1/teams`

| Method | Path | Roles | Description |
|---|---|---|---|
| POST | `/` | Student, Admin | Create team + add members |
| GET | `/my` | Authenticated | List my teams |
| GET | `/:id` | Authenticated | Team details + member list |

### Posters — `/api/v1/posters`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/templates` | Authenticated | List poster templates |
| GET | `/` | Authenticated | List posters |
| POST | `/` | Coordinator, Admin | Create poster (achievement must be Verified) |
| GET | `/:id` | Authenticated | Poster details |
| PUT | `/:id` | Coordinator, Admin | Edit poster |
| PUT | `/:id/publish` | Coordinator, Admin | Publish / unpublish poster |

### Files — `/api/v1/files`

| Method | Path | Roles | Description |
|---|---|---|---|
| POST | `/certificate` | Student, Admin | Upload certificate → Google Drive |
| POST | `/photo` | Authenticated | Upload profile photo → Google Drive |
| POST | `/poster/:posterId` | Coordinator, Admin | Upload poster image → Google Drive |
| GET | `/metadata/:fileId` | Authenticated | Get Drive file metadata |
| GET | `/stream/:fileId` | Authenticated | Stream file from Drive |

### Reports — `/api/v1/reports`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/dashboard` | All | Achievement metrics (role-scoped) |
| GET | `/logs` | Staff | Report export audit log |
| POST | `/log` | Staff | Record a report export event |

### Coordinator — `/api/v1/coordinator`

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/categories` | Coordinator, Admin | Own assignment (or all, for Admin) |
| POST | `/categories` | Admin | Assign coordinator to category |
| DELETE | `/categories/:categoryId` | Admin | Remove assignment |

### Departments & Categories

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/api/v1/departments` | Authenticated | List all departments |
| GET | `/api/v1/categories` | Authenticated | List all categories |

---

## Development Mock Tokens

When `SUPABASE_URL` is not configured, mock Bearer tokens bypass Supabase:

| Token | Role |
|---|---|
| `mock_token_student` | Student |
| `mock_token_coordinator` | Coordinator |
| `mock_token_admin` | Admin |
| `mock_token_hod` | HOD |
| `mock_token_faculty` | Faculty |

---

## Project Structure

```
backend/
├── server.js                  # Express entry point
└── src/
    ├── config/env.js          # Environment variable loader
    ├── constants/             # roles, categories, levels, status
    ├── controllers/           # HTTP request handlers
    ├── integrations/
    │   ├── supabase/          # client.js, db.js (DB abstraction)
    │   └── googleDrive/       # client.js, driveService.js
    ├── middleware/            # auth, roleGuard, errorHandler, upload
    ├── routes/                # Express routers (index + per-resource)
    ├── services/              # Business logic layer
    ├── utils/                 # logger, response helpers
    └── validators/            # Input validation schemas
```

---

## Key Architecture Notes

- **Verification uses a Supabase RPC** (`decide_achievement_verification`) for atomic row-locked updates — not direct DML.
- **Resubmission creates a NEW achievement record** with `resubmission_of_id` pointing to the rejected parent. The old record is preserved for audit.
- **Coordinator category enforcement**: Coordinators can only see/verify achievements in their assigned category (`coordinator_categories` table).
- **Google Drive** is the file backend. The backend stores Drive file IDs in the DB; it never stores binary data in Supabase Storage directly.
- **Service-role key** is used server-side only. It is never sent to the frontend.
