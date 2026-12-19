# TalentIQ Architecture (Phase 1 Baseline)

## System Overview

TalentIQ is structured as three decoupled services with strict responsibility boundaries:

- **`frontend/` (React 19 + Vite 8 + Tailwind CSS v4, ESM JavaScript):** Renders separate role-based dashboards and workflows for **Admin**, **Recruiter**, and **Candidate**, communicating exclusively with the Express REST API. It has no direct database driver or credentials.
- **`backend/` (Node.js + Express 5 + Mongoose 9 + Zod 4, CommonJS JavaScript):** Owns environment validation, security middleware, authentication & RBAC (Phase 2), `organizationId`-based multi-tenant isolation (Phases 2+), business logic, MongoDB Atlas persistence, modular resume storage (`local` v1 → AWS S3 later), audit logging, ML orchestration, and server-side proxying for both AI assistants.
- **`ml-service/` (Python + FastAPI + Docker):** Planned internal microservice (Phase 7) for resume text extraction, skill extraction, TF-IDF vectorization, cosine similarity, and explainable candidate-job matching scores. No Random Forest / supervised classifier without real labeled training data. Called only by the backend with `X-Internal-API-Key`.
- **Database:** MongoDB Atlas (connected strictly from `backend/`).
- **External LLM API (Phase 8):** Called strictly from `backend/` using server-side credentials to power:
  - **Candidate Assistant:** resume suggestions, interview preparation, skill-gap explanations.
  - **Recruiter Assistant:** candidate summaries, job description assistance, matching score explanations.

## User Roles & Multi-Tenancy (Planned for Phase 2+)

- **Roles:** `admin`, `recruiter`, `candidate`.
- **Multi-tenancy:** Tenant-owned records carry `organizationId`. Authenticated recruiter/admin queries are scoped by `req.user.organizationId` derived server-side (never trusted from client input).
- **Candidate isolation:** Candidates browse published `open` jobs, manage their own profile/resume, and access only their own applications and interviews. Applications inherit `job.organizationId`.

## Implemented Backend Request Lifecycle (Phase 1)

1. **`requestId`** (`src/middleware/requestId.js`): Validates incoming `X-Request-Id` (`^[A-Za-z0-9._-]{8,64}$`) or generates a UUID, attaches `req.id`, and echoes `X-Request-Id`.
2. **`helmet` & `cors`** (`src/app.js`): Disables `x-powered-by`, sets Helmet security headers, and configures CORS for `CLIENT_URL` with `credentials: true`.
3. **Body parsing** (`src/app.js`): `express.json` and `express.urlencoded` with a `1mb` limit. (File uploads will use Multer separately in Phase 3.)
4. **Rate limiting** (`src/middleware/rateLimiter.js` + `src/app.js`): Uses `express-rate-limit` v8 (`standardHeaders: "draft-8"`, `legacyHeaders: false`) on `/api/*`. Explicitly skips `/api/health` and `/api/health/ready` (normalized for trailing slashes). Also exports `createAuthLimiter` for Phase 2.
5. **Routes**:
   - `GET /api/health` (`src/routes/health.routes.js`): Liveness probe returning `200` with uptime and timestamp.
   - `GET /api/health/ready` (`src/routes/health.routes.js`): Readiness probe returning `200` when MongoDB is connected or `503` when disconnected, plus boolean `configured` status for `mlService` and `aiAssistant` (never exposing keys).
   - `GET /api/v1` (`src/routes/index.js`): Versioned API root where Phases 2–8 feature routers will mount.
6. **`notFound`** (`src/middleware/notFound.js`): Converts unmatched routes into a `404` `AppError` (`ROUTE_NOT_FOUND`).
7. **`errorHandler`** (`src/middleware/errorHandler.js`): Normalizes `AppError`, Zod 4 `ZodError`, malformed JSON (`SyntaxError`), Mongoose `CastError` / `ValidationError`, MongoDB duplicate key (`11000`), JWT errors, and `MulterError`. Hides internal messages (for unexpected errors) and stack traces when `NODE_ENV === "production"`.

## Standard Response Envelope (`src/utils/apiResponse.js`)

Success:
```json
{
  "success": true,
  "message": "Optional message",
  "data": {},
  "meta": {}
}
```

Error:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [],
    "requestId": "uuid"
  }
}
```

## Key Phase 1 Files & Decisions

- **Fail-fast env validation (`src/config/env.js`):** Zod 4 validates `NODE_ENV`, `PORT`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, optional `JWT_REFRESH_*`, `ML_SERVICE_*`, `LLM_*`, `STORAGE_PROVIDER` (`local` | `s3`), `UPLOAD_DIR`, `MAX_UPLOAD_MB`, `RATE_LIMIT_*`, and `LOG_LEVEL`. Enforces `>= 32`-char JWT secrets in production.
- **Test isolation:** `dotenv` loads in `src/server.js`, not `src/app.js`, so tests can import `app.js` without reading live credentials. (`server.js` must load `dotenv` before importing `app.js` so `CLIENT_URL` and rate-limit env vars apply.)
- **MongoDB lifecycle (`src/config/db.js`):** Mongoose 9 connection helper with `strictQuery: true`, connection event logging, and graceful close (no legacy deprecated options).
- **Graceful shutdown (`src/server.js`):** Handles `SIGTERM`, `SIGINT`, `unhandledRejection`, and `uncaughtException` with a 10-second forced-exit fallback.
- **Structured logging with redaction (`src/config/logger.js`):** Outputs JSON logs with case-insensitive key redaction (passwords, secrets, tokens, API keys, auth headers, cookies, MongoDB URIs) and circular-reference protection.
- **Express 5 compatibility:** Uses native async error forwarding and does not mutate read-only `req.query`.
- **Testing setup (`backend/jest.config.js`):** Jest config targets `**/tests/**/*.test.js` in Node environment (`jest` and `supertest` must be installed in `backend/devDependencies` to run `npm test`).
