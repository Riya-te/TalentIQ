# TalentIQ — AI-Powered Recruitment & Candidate Intelligence Platform

Production-oriented full-stack platform built with decoupled services:

- **`backend/`:** Node.js + Express 5 + MongoDB Atlas (Mongoose 9) + Zod 4 (CommonJS)
- **`frontend/`:** React 19 + Vite 8 + Tailwind CSS v4 (ESM) *(planned Phase 5+)*
- **`ml-service/`:** Python + FastAPI + Docker *(planned Phase 7+; TF-IDF + cosine similarity + explainable scoring)*

---

## Completed Backend Phases

- **Phase 1 — Backend Foundation & Hardening:** Zod 4 env validation, MongoDB Atlas connection lifecycle, Helmet/CORS, `X-Request-Id`, rate limiting, centralized error handling, `/api/health` & `/api/health/ready`, structured JSON logging with secret redaction, Jest + Supertest setup.
- **Phase 2 — Authentication, Multi-Tenancy & RBAC:** `Organization`, `User` (`admin`, `recruiter`, `candidate`), `Invitation`, `RefreshToken`, bcryptjs hashing, short-lived access JWT + `HttpOnly` rotating refresh cookie with reuse detection, CSRF origin checks, `tokenVersion` revocation (hidden from API responses), `organizationId` tenant isolation.
- **Phase 3 — Jobs, Candidate Profiles, Applications & Modular Resume Storage:** Full CRUD, search/filtering/pagination, status transition state machines, private recruiter notes, candidate profile completion percentage, provider-based local resume storage (ready for AWS S3 later), PDF/DOCX binary signature validation, path-traversal protection, and authorized downloads.

---

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and replace placeholder values (never commit real secrets):

| Variable | Description | Default |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `PORT` | HTTP server port | `5000` |
| `CLIENT_URL` | Allowed frontend origin (CORS + CSRF) | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB Atlas connection string (`mongodb+srv://...`) | *(required)* |
| `JWT_SECRET` | Access token secret (`>= 32` chars in production) | *(required)* |
| `JWT_REFRESH_SECRET` | Optional dedicated refresh token secret (`>= 32` chars in prod) | falls back to `JWT_SECRET` |
| `STORAGE_PROVIDER` | Resume storage backend (`local`; `s3` reserved for later) | `local` |
| `UPLOAD_DIR` | Private local directory for resume files (outside public web root) | `uploads` |
| `MAX_UPLOAD_MB` | Maximum resume upload size in MB (capped at 25) | `5` |
| `RATE_LIMIT_WINDOW_MS` | Global rate-limit window | `900000` |
| `RATE_LIMIT_MAX` | Global max requests per window | `200` |

---

## Phase 3 API Endpoints (`/api/v1`)

### Jobs
| Method & Path | Access | Description |
| :--- | :--- | :--- |
| `GET /api/v1/jobs` | Public / Candidate | Browse published open jobs (paginated, filtered, sorted) |
| `GET /api/v1/jobs/search` | Public / Candidate | Search published jobs by `keyword`, `skills`, `location`, `employmentType`, `workplaceType`, `experienceLevel` |
| `GET /api/v1/jobs/:jobId/public` | Public / Candidate | Public details of a published job (`404` for draft/closed/archived) |
| `POST /api/v1/jobs` | `recruiter` / `admin` | Create a job (defaults to `draft`, org derived from `req.user.organizationId`) |
| `GET /api/v1/jobs/manage` | `recruiter` / `admin` | List all jobs belonging to the authenticated organization |
| `GET /api/v1/jobs/:jobId` | `recruiter` / `admin` | Get org job details (cross-org → `404`) |
| `PATCH /api/v1/jobs/:jobId` | `recruiter` / `admin` | Update org job fields |
| `PATCH /api/v1/jobs/:jobId/status` | `recruiter` / `admin` | Transition status (`draft`, `published`, `closed`, `archived`) |
| `DELETE /api/v1/jobs/:jobId` | `recruiter` / `admin` | Delete job only if it has zero applications (`409` otherwise) |
| `GET /api/v1/jobs/:jobId/applications` | `recruiter` / `admin` | List applications for an org job (includes private `recruiterNotes`) |

### Candidate Profiles
| Method & Path | Access | Description |
| :--- | :--- | :--- |
| `GET /api/v1/candidates/me` | `candidate` | Retrieve (or initialize) own candidate profile |
| `PATCH /api/v1/candidates/me` | `candidate` | Update own profile; recalculates `profileCompletionPercentage` |
| `GET /api/v1/candidates/:candidateId` | `recruiter` / `admin` | View candidate profile only if they applied to your org |
| `GET /api/v1/candidates/:candidateId/profile` | `recruiter` / `admin` | Alias returning authorized candidate profile |

### Resumes (Local Storage Provider v1)
| Method & Path | Access | Description |
| :--- | :--- | :--- |
| `POST /api/v1/resumes` | `candidate` | Upload/replace PDF or DOCX (`multipart/form-data`, field name `resume`) |
| `GET /api/v1/resumes/me` | `candidate` | Get current resume metadata (never exposes `storageKey` or filesystem paths) |
| `GET /api/v1/resumes/:resumeId` | Owner / Authorized recruiter | Get resume metadata |
| `GET /api/v1/resumes/:resumeId/download` | Owner / Authorized recruiter | Download resume as attachment (`X-Content-Type-Options: nosniff`) |
| `DELETE /api/v1/resumes/:resumeId` | `candidate` | Delete unreferenced resume (`409 RESUME_IN_USE` if attached to an application) |

### Applications
| Method & Path | Access | Description |
| :--- | :--- | :--- |
| `POST /api/v1/applications` | `candidate` | Apply to a published open job before its deadline |
| `GET /api/v1/applications/me` | `candidate` | List own applications (`recruiterNotes` excluded) |
| `GET /api/v1/applications/:applicationId` | Owner / Org recruiter | View application (`recruiterNotes` visible only to owning org recruiter/admin) |
| `PATCH /api/v1/applications/:applicationId/withdraw` | `candidate` | Withdraw an eligible application (`submitted`, `under_review`, `shortlisted`, `interview`) |
| `PATCH /api/v1/applications/:applicationId/status` | `recruiter` / `admin` | Update status with transition validation & `statusHistory` entry |
| `PATCH /api/v1/applications/:applicationId/notes` | `recruiter` / `admin` | Update private organization `recruiterNotes` |

### Example Requests

**Create Job (`POST /api/v1/jobs`)**
```json
{
  "title": "Senior Backend Engineer",
  "description": "Design and build scalable TalentIQ APIs and MongoDB pipelines.",
  "requiredSkills": ["Node.js", "Express", "MongoDB"],
  "preferredSkills": ["Docker"],
  "experienceLevel": "senior",
  "minimumExperience": 4,
  "maximumExperience": 8,
  "employmentType": "full_time",
  "workplaceType": "remote",
  "location": "Bengaluru, India",
  "salaryRange": { "minimum": 120000, "maximum": 160000, "currency": "USD" },
  "openings": 2,
  "department": "Engineering"
}
```

**Upload Resume (`POST /api/v1/resumes`)**
- Headers: `Authorization: Bearer <candidateAccessToken>`
- Body: `form-data` with key `resume` (File, `.pdf` or `.docx`, max `MAX_UPLOAD_MB` MB; validated by real binary content signature)

**Apply to Job (`POST /api/v1/applications`)**
```json
{
  "jobId": "<publishedJobObjectId>",
  "coverLetter": "Excited to contribute to the engineering team."
}
```

---

## Local Resume Storage Notes

- Files are stored outside public static roots under `UPLOAD_DIR` (default `backend/uploads/`, ignored by `.gitignore`) with randomized UUID keys (`resumes/<uuid>.pdf`).
- User filenames are sanitized and stored as metadata only — never used as disk paths.
- Storage operations flow through `StorageProvider` → `LocalStorageProvider` → `storage.service.js`, keeping future AWS S3 migration isolated to a single provider class.

---

## Running Locally & Tests

```powershell
cd backend
npm install
npm run dev      # starts Express server on PORT (default 5000)
npm test         # runs all Jest + Supertest suites
npm test -- --detectOpenHandles
`````
