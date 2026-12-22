# TalentIQ API Integration Reference (Backend Phases 1–3)

Base URL: `VITE_API_BASE_URL` (default `http://localhost:5000/api/v1`).

## Response Envelope s

- **Success:** `{ "success": true, "message"?: string, "data"?: any, "meta"?: { page, limit, total, totalPages, hasNextPage, hasPrevPage } }`
- **Error:** `{ "success": false, "error": { "code": string, "message": string, "details"?: [{ field, message }], "requestId"?: string } }`

## Authentication & Session

| Method | Endpoint | Auth | Body / Headers | Success |
| :--- | :--- | :--- | :--- | :--- |
| POST | `/auth/register/candidate` | Public | `{ fullName, email, password, profile? }` | `201` `{ user, organization: null, accessToken }` + `HttpOnly` cookie `talentiq_rt` |
| POST | `/auth/register/recruiter` | Public | `{ fullName, email, password, profile?, organization: { name, companyEmail, website?, industry? } }` | `201` `{ user, organization, accessToken }` + cookie |
| POST | `/auth/accept-invitation` | Public | `{ token, fullName, password, profile? }` | `201` `{ user, organization, accessToken }` + cookie |
| POST | `/auth/login` | Public | `{ email, password }` | `200` `{ user, organization, accessToken }` + cookie |
| POST | `/auth/refresh` | Cookie `talentiq_rt` | `{}` (`withCredentials: true`) | `200` `{ user, organization, accessToken }` + rotated cookie |
| POST | `/auth/logout` | Cookie `talentiq_rt` | none (`withCredentials: true`) | `200` clears cookie & revokes family |
| GET | `/auth/me` | Bearer | none | `200` `{ user, organization }` |
| PATCH | `/auth/me` | Bearer | `{ fullName?, profile? }` | `200` `{ user }` |
| PATCH | `/auth/change-password` | Bearer | `{ currentPassword, newPassword }` | `200` `{ user, accessToken }` + new cookie |

## Organization (`admin` role only, scoped to `req.user.organizationId`)

| Method | Endpoint | Body | Success |
| :--- | :--- | :--- | :--- |
| GET | `/organization` | none | `200` `{ organization }` |
| PATCH | `/organization` | `{ name?, companyEmail?, website?, industry? }` | `200` `{ organization }` |
| GET | `/organization/members` | none | `200` `{ members }` |
| GET | `/organization/members/:id` | none | `200` `{ member }` |
| PATCH | `/organization/members/:id/status` | `{ status: "active" \| "suspended" \| "inactive" }` | `200` `{ member }` |
| PATCH | `/organization/members/:id/role` | `{ role: "admin" \| "recruiter" }` | `200` `{ member }` |
| GET | `/organization/invitations` | none | `200` `{ invitations }` |
| POST | `/organization/invitations` | `{ email }` | `201` `{ invitation, invitationToken }` |
| DELETE | `/organization/invitations/:id` | none | `200` `{ invitation }` |

## Jobs

| Method | Endpoint | Auth / Role | Query / Body | Success |
| :--- | :--- | :--- | :--- | :--- |
| GET | `/jobs` | Public | `page, limit, keyword, skills, location, employmentType, workplaceType, experienceLevel, department, sortBy, sortOrder` | `200` paginated published jobs |
| GET | `/jobs/search` | Public | same query params | `200` paginated published jobs |
| GET | `/jobs/:jobId/public` | Public | none | `200` `{ job }` |
| GET | `/jobs/manage` | `admin`, `recruiter` | same query params + `status` | `200` paginated org jobs |
| POST | `/jobs` | `admin`, `recruiter` | job payload (strict schema) | `201` `{ job }` |
| GET | `/jobs/:jobId` | `admin`, `recruiter` | none | `200` `{ job }` |
| PATCH | `/jobs/:jobId` | `admin`, `recruiter` | partial job payload | `200` `{ job }` |
| PATCH | `/jobs/:jobId/status` | `admin`, `recruiter` | `{ status: "draft" \| "published" \| "closed" \| "archived" }` | `200` `{ job }` |
| DELETE | `/jobs/:jobId` | `admin`, `recruiter` | none | `200` `{ deleted, id }` (`409` if applications exist) |
| GET | `/jobs/:jobId/applications` | `admin`, `recruiter` | `page, limit, status, sortOrder` | `200` paginated org applications w/ `recruiterNotes` |

## Candidate Profiles

| Method | Endpoint | Auth / Role | Body | Success |
| :--- | :--- | :--- | :--- | :--- |
| GET | `/candidates/me` | `candidate` | none | `200` `{ profile }` |
| PATCH | `/candidates/me` | `candidate` | allowlisted profile fields | `200` `{ profile }` |
| GET | `/candidates/:candidateId` | `admin`, `recruiter` | none | `200` `{ profile }` (only if applied to org) |
| GET | `/candidates/:candidateId/profile` | `admin`, `recruiter` | none | `200` `{ profile }` |

## Resumes

| Method | Endpoint | Auth / Role | Body | Success |
| :--- | :--- | :--- | :--- | :--- |
| POST | `/resumes` | `candidate` | `multipart/form-data`, field `resume` (PDF/DOCX) | `201` `{ resume }` |
| GET | `/resumes/me` | `candidate` | none | `200` `{ resume }` |
| GET | `/resumes/:resumeId` | Owner / Authorized org recruiter | none | `200` `{ resume }` |
| GET | `/resumes/:resumeId/download` | Owner / Authorized org recruiter | none | `200` binary stream (`attachment`) |
| DELETE | `/resumes/:resumeId` | `candidate` | none | `200` `{ deleted, id }` (`409` if in use) |

## Applications

| Method | Endpoint | Auth / Role | Query / Body | Success |
| :--- | :--- | :--- | :--- | :--- |
| POST | `/applications` | `candidate` | `{ jobId, resumeId?, coverLetter? }` | `201` `{ application }` |
| GET | `/applications/me` | `candidate` | `page, limit, status, sortOrder` | `200` paginated own applications (`recruiterNotes` excluded) |
| GET | `/applications/:applicationId` | Owner / Org recruiter | none | `200` `{ application }` |
| PATCH | `/applications/:applicationId/withdraw` | `candidate` | none | `200` `{ application }` |
| PATCH | `/applications/:applicationId/status` | `admin`, `recruiter` | `{ status, note? }` | `200` `{ application }` |
| PATCH | `/applications/:applicationId/notes` | `admin`, `recruiter` | `{ recruiterNotes }` | `200` `{ application }` |

## Known Gaps (Not Yet Implemented in Backend)

- No dedicated aggregate analytics/dashboard metrics endpoint exists yet; dashboards compute real counts from existing list endpoints (`GET /jobs/manage`, `GET /jobs/:jobId/applications`, `GET /applications/me`, `GET /candidates/me`, `GET /resumes/me`).
- `recruiter` role cannot call `/organization/*` endpoints (restricted to `admin`). Recruiters view their own org summary from `GET /auth/me`.
- No notifications, interviews, or ML/AI assistant endpoints exist yet.
