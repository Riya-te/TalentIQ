# TalentIQ — AI-Powered Recruitment & Candidate Intelligence Platform

![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express_5.3-339933?logo=node.js&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9.13-47A248?logo=mongodb&logoColor=white)
![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-Test_Mode-02042B?logo=razorpay&logoColor=white)

> An end-to-end, multi-tenant recruitment and candidate intelligence platform connecting candidates, hiring teams, and organization admins through structured hiring workflows, explainable Python ML matching, persistent study planning, and a dual-mode Gemini AI Companion.

**Repository:** [https://github.com/Riya-te/TalentIQ](https://github.com/Riya-te/TalentIQ)

---

## Table of Contents

- [Project Introduction](#project-introduction)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Application Screenshots](#application-screenshots)
- [Project Folder Structure](#project-folder-structure)
- [Database Architecture](#database-architecture)
- [API Documentation](#api-documentation)
- [Installation and Local Setup](#installation-and-local-setup)
- [Environment Variables](#environment-variables)
- [Docker Setup](#docker-setup)
- [Security](#security)
- [Testing](#testing)
- [Planned Deployment Architecture](#planned-deployment-architecture)
- [Future Improvements](#future-improvements)
- [Contributing and License](#contributing-and-license)

---

## Project Introduction

### Problem Statement
Traditional recruitment portals act mainly as form-and-listing boards: candidates submit resumes without understanding why they match or miss role requirements, while recruiters manually screen unstructured PDF/DOCX files across fragmented tools without explainable metrics or strong organization-level isolation.

### Project Objectives
- Deliver a modular, multi-tenant MERN + FastAPI architecture with strict role-based access control (`candidate`, `recruiter`, `admin`).
- Provide transparent, explainable skill-gap analysis and candidate-job matching backed by a shared canonical skill taxonomy (`shared/skill_taxonomy.json`).
- Equip students and job seekers with persistent career preparation tools (resume intelligence, YouTube learning recommendations, study planner, and dual-mode AI Companion).
- Ensure job applications and fair hiring consideration always remain **free**; optional Razorpay Test Mode billing unlocks only career-prep premium plans.

### How TalentIQ Differs from a Traditional Recruitment Portal
| Aspect | Traditional Portal | TalentIQ |
| :--- | :--- | :--- |
| Matching | Opaque black-box score or manual keyword scan | Separates rule-based canonical skill coverage (`0–100%`) from uncalibrated FastAPI TF-IDF lexical similarity (`0–1`) |
| Missing Skills | Treated as hard rejection criteria | Explicitly labeled *not found in resume* rather than assumed unknown |
| Candidate Tools | Static application list | Resume parsing, skill-gap analysis, YouTube tutorials, persistent Study Planner, Career & Study AI Companion, real-time notifications |
| Recruiter Tools | Flat applicant table | Organization-scoped Recruiter Intelligence with ranking, multi-criteria filtering, and side-by-side comparison (up to 3 candidates) |
| Architecture | Single monolith | Decoupled React SPA, Express 5 API gateway, internal-only FastAPI ML service, and MongoDB Atlas |

---

## Key Features

### Candidate Dashboard (`/candidate/*`)
- **Registration & Authentication:** Self-registration, login, rotating `HttpOnly` refresh cookie, password change, and account settings.
- **Profile Management:** Editable skills, education, work experience, projects, certifications, portfolio/LinkedIn/GitHub links, and backend-computed `profileCompletionPercentage`.
- **Job Search & Application:** Browse and search published jobs by keyword, skills, location, employment type, workplace type, and experience level; submit applications with cover letters and attached resumes; withdraw eligible applications.
- **Application Tracking:** View applied jobs with company name, location, submission date, current status (`Applied`, `Under Review`, `Shortlisted`, `Interview`, `Selected`, `Rejected`, `Withdrawn`), direct job link, and timestamped status history.
- **Notifications:** Header bell icon with live unread badge, dropdown list, mark-individual-read, mark-all-read, and direct links to related applications.
- **Resume Upload & Analysis:** PDF/DOCX upload validated by binary content signature, local UUID-based storage provider, authorized download, parsing via internal FastAPI service (with Node.js fallback and optional OCR fallback when system binaries are available).
- **Skill-Gap Analysis & Learning Roadmaps:** Compare resume/profile evidence against curated roles or published TalentIQ jobs, view matched and missing required/preferred skills, fetch cached YouTube tutorial recommendations (server-side proxy), and track roadmap progress (`not_started`, `learning`, `completed`).
- **Study Planner:** Persistent MongoDB-backed study topic checklist with subjects, target revision dates, due/overdue alerts, status transitions (`Not Started`, `Revising`, `Completed`), completion timestamps, and server-computed progress statistics. No Gemini API calls required.
- **AI Companion (Dual Mode):** Separate **Career Assistant** (navy/blue dashboard grounded in the candidate's own authorized Resume Intelligence snapshot) and **Study Assistant** (lavender/purple academic studio isolated from resume data), independent conversation histories, Markdown + GFM table + syntax-highlighted code rendering, copy, and regenerate controls.
- **Premium Membership (Test Mode):** Free vs. Premium (`₹199 / month`, 30-day one-time payment) comparison page with dynamic Razorpay Checkout, server-side signature verification, and payment history.

### Recruiter Dashboard (`/recruiter/*`)
- **Organization & Job Management:** Create, edit, publish, close, archive, and safely delete draft/empty job postings strictly scoped to `organizationId`.
- **Candidate Applications:** View applicants in Pipeline or List views, inspect authorized candidate profiles, download resumes, record private organization-only `recruiterNotes`, and review full status history.
- **Recruiter Intelligence:**
  - Candidate ranking against a selected job description using shared canonical skills and FastAPI TF-IDF matching.
  - Multi-filter search by skills (AND semantics, case/whitespace/alias-aware), minimum experience, minimum skill coverage, minimum lexical similarity, and application status.
  - Separate display of matched skills, missing required skills, missing preferred skills, required/preferred coverage bars, and uncalibrated lexical similarity (`0–1`).
  - Side-by-side comparison for **2 to 3 candidates** highlighting shared skills and unique skills per applicant.
- **Application Status Management:** Validated lifecycle transitions (`submitted` → `under_review` → `shortlisted` → `interview` → `hired` / `rejected`), displayed consistently as **Applied**, **Under Review**, **Shortlisted**, **Interview**, **Selected**, and **Rejected**, automatically creating idempotent candidate notifications without exposing private `recruiterNotes`.

### Admin Dashboard (`/admin/*`)
- **Organization Management:** Edit organization metadata and status.
- **User & Invitation Management:** List organization members, update member status/role, issue and revoke recruiter invitations.
- **Recruitment Analytics:** Organization-level job/application statistics, pipeline funnel bars, conversion rates (`shortlistRate`, `interviewRate`, `selectionRate`), and privacy-safe recent application activity (excludes private `recruiterNotes` and candidate emails).

### AI & ML Pipeline
- **Resume Parsing:** Extracts text, word/character counts, canonical skills, experience, projects, education, certifications, and achievements from PDF and DOCX (paragraphs, tables, headers, footers) via FastAPI (`ml_service`) with Node.js fallback and optional Tesseract OCR fallback (`ocr_parser`).
- **Skill Extraction & Taxonomy:** Shared JSON taxonomy (`shared/skill_taxonomy.json`, 78 canonical skills + aliases) loaded by both Node.js and Python.
- **Candidate-Job Matching:** Scikit-learn TF-IDF vectorization (`ngram_range=(1, 2)`, sublinear TF, tech-token preservation for `C++`, `C#`, `.NET`, `Node.js`, `CI/CD`) + cosine similarity with top overlapping terms.
- **Learning Recommendations:** Server-side YouTube Data API v3 proxy with 2-tier caching (`YoutubeCache` collection + in-memory cache) and PII query blocking.
- **Gemini AI Companion:** Server-side Google Gemini Developer API integration (`x-goog-api-key` header, `gemini-4-hydrogen` default configured via env, bounded exponential-backoff retry for transient `503` responses, strict prompt-injection isolation).

### Platform & DevOps Capabilities
- Persistent MongoDB notifications with sparse unique `eventKey` deduplication.
- Persistent candidate Study Planner with real server-side progress calculations.
- Razorpay Test Mode one-time payments with raw-body webhook signature verification and event-ID idempotency.
- Multi-stage, non-root Dockerfiles with health checks, internal bridge networking, and named upload volume via Docker Compose.

---

## Technology Stack

### Frontend (`frontend/`)
| Technology | Version (`package.json`) | Purpose |
| :--- | :--- | :--- |
| React | `^19.3.1` | UI component library |
| Vite | `^8.4.3` | Dev server and production bundler |
| Tailwind CSS / `@tailwindcss/vite` | `^4.3.5` | Utility-first styling |
| React Router DOM | `^7.18.8` | Client-side routing and role guards |
| Axios | `^1.22.0` | HTTP client with in-memory JWT & refresh interceptor |
| Lucide React | `^1.94.0` | Icon library |
| `react-markdown` / `remark-gfm` | `^10.1.0` / `^4.0.1` | Safe GFM Markdown rendering (tables, lists, headings) |
| `rehype-highlight` / `highlight.js` | `^7.0.2` / `^11.13.0` | Syntax highlighting for fenced code blocks |
| ESLint | `^10.17.0` | Static code linting |

### Backend (`backend/`)
| Technology | Version (`package.json`) | Purpose |
| :--- | :--- | :--- |
| Node.js | `22-alpine` (Docker) | Runtime environment (CommonJS) |
| Express | `^5.3.0` | REST API framework |
| Mongoose | `^9.13.6` | MongoDB Atlas ODM |
| Zod | `^4.6.7` | Environment and request validation |
| `jsonwebtoken` | `^9.0.3` | Access and refresh JWTs |
| `bcryptjs` | `^3.0.3` | Password hashing |
| `helmet` / `cors` | `^9.0.0` / `^2.8.6` | Security headers and origin control |
| `express-rate-limit` | `^8.7.6` | Global, auth, chat, YouTube, and payment rate limiting |
| `multer` | `^2.5.0` | Multipart resume upload handling |
| `razorpay` | `^2.9.9` | Razorpay Orders SDK (Test Mode) |
| `dotenv` | `^18.0.10` | Environment variable loading |
| Jest / Supertest | `^30.5.2` / `^7.3.2` | Automated backend unit and API tests |

### Database
- **MongoDB Atlas** (cloud-hosted MongoDB; no local database container is required or configured).

### AI & ML Service (`ml-service/`)
| Technology | Version (`requirements.txt`) | Purpose |
| :--- | :--- | :--- |
| Python | `3.12-slim` (Docker) | ML microservice runtime |
| FastAPI | `0.115.6` | Internal REST API |
| Uvicorn | `0.34.0` | ASGI server |
| Pydantic | `2.10.4` | Request/response schema validation |
| scikit-learn | `1.6.1` | TF-IDF vectorization and cosine similarity |
| `pypdf` / `python-docx` | `5.1.0` / `1.1.2` | PDF and DOCX text extraction |
| `pdf2image` / `pytesseract` / `Pillow` | `1.17.0` / `0.3.13` / `11.1.0` | Optional OCR fallback (with `tesseract-ocr` & `poppler-utils` in Docker) |
| `pytest` / `httpx` | `8.3.4` / `0.28.1` | Automated ML service tests |
| Google Gemini API | Developer REST `v1beta` | External LLM called strictly by Express backend |

### DevOps & Tooling
- **Docker** & **Docker Compose** (multi-stage builds, non-root containers, health checks)
- **Nginx** (`nginxinc/nginx-unprivileged:1.27-alpine` for static SPA serving)
- **Git & GitHub**

---

## System Architecture

```mermaid
flowchart TB
    Browser["User Browser (Host)"]
    FE["Frontend Container / Vite Dev<br/>React 19 + Nginx (:5173 -> :8080)"]
    BE["Express 5 Backend API<br/>Node.js (:5000)"]
    ML["FastAPI ML Service<br/>Internal Only (:8000)"]
    DB[("MongoDB Atlas<br/>Mongoose 9")]
    VOL[("Local Resume Volume<br/>talentiq_uploads")]
    TAX["shared/skill_taxonomy.json<br/>78 Canonical Skills & Aliases"]
    GEMINI["Google Gemini API<br/>(v1beta generateContent)"]
    YT["YouTube Data API v3"]
    RZP["Razorpay API<br/>(Test Mode)"]

    Browser -->|"HTTP(S) UI Load"| FE
    Browser -->|"REST /api/v1/* (Bearer JWT + HttpOnly Cookie)"| BE

    BE -->|"Mongoose ODM (TLS)"| DB
    BE -->|"LocalStorageProvider"| VOL
    BE -->|"Internal HTTP + X-Internal-API-Key<br/>http://ml-service:8000"| ML
    BE -->|"Server-side x-goog-api-key"| GEMINI
    BE -->|"Server-side API Key (cached)"| YT
    BE -->|"Orders API + Raw-Body Webhook HMAC"| RZP

    TAX -.->|"Loaded at startup"| BE
    TAX -.->|"Loaded at startup"| ML
```

**Communication Boundaries:**
- **Browser → Backend (public):** Calls `VITE_API_BASE_URL` (`http://localhost:5000/api/v1`) with `withCredentials: true` for `HttpOnly` refresh cookies and `Authorization: Bearer <accessToken>` kept only in JS memory.
- **Backend → ML Service (internal only):** Uses Docker DNS (`http://ml-service:8000`) or loopback (`http://127.0.0.1:8000`) authenticated via `X-Internal-API-Key`. The ML service has **no host port binding** in Compose and is never called directly by browsers.
- **Backend → External APIs:** Gemini, YouTube, MongoDB Atlas, and Razorpay secrets remain strictly on the Express server.

---

## Application Screenshots

> Screenshots are not yet stored in this repository. To add them, place PNG/JPG captures under `docs/screenshots/` and link them below.

| View | Suggested Path | Status |
| :--- | :--- | :--- |
| Landing Page | `docs/screenshots/landing-page.png` | Pending capture |
| Candidate Dashboard | `docs/screenshots/candidate-dashboard.png` | Pending capture |
| Recruiter Dashboard | `docs/screenshots/recruiter-dashboard.png` | Pending capture |
| Admin Dashboard | `docs/screenshots/admin-dashboard.png` | Pending capture |
| Recruiter Intelligence (Ranking & Comparison) | `docs/screenshots/recruiter-intelligence.png` | Pending capture |
| AI Companion (Career & Study Modes) | `docs/screenshots/ai-companion.png` | Pending capture |
| Resume Intelligence & Skill-Gap Analysis | `docs/screenshots/resume-analysis.png` | Pending capture |
| Study Planner | `docs/screenshots/study-planner.png` | Pending capture |
| Premium Plan & Razorpay Checkout | `docs/screenshots/premium-page.png` | Pending capture |

---

## Project Folder Structure

```text
TalentIQ/
├── frontend/                       # React 19 + Vite 8 + Tailwind CSS 4 SPA
│   ├── public/                     # Static icons, images, and hero video asset
│   ├── src/
│   │   ├── assets/                 # Bundled frontend assets
│   │   ├── components/             # Reusable UI, guards, chat, intelligence, notifications, layouts
│   │   ├── context/                # AuthContext and ToastContext
│   │   ├── pages/                  # public/, candidate/, recruiter/, admin/, shared/
│   │   ├── services/               # Axios API clients (one module per domain)
│   │   ├── utils/                  # Constants, labels, formatters
│   │   ├── App.jsx                 # Route tree and role-based route guards
│   │   ├── index.css               # Tailwind v4 theme and scoped Markdown CSS
│   │   └── main.jsx                # React entrypoint
│   ├── tests/                      # markdown.test.js (Node test runner + Vite SSR)
│   ├── Dockerfile                  # Multi-stage Vite -> nginx-unprivileged
│   ├── nginx.conf                  # SPA fallback, gzip, and security headers
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── backend/                        # Node.js + Express 5 + Mongoose 9 API (CommonJS)
│   ├── src/
│   │   ├── config/                 # env (Zod), db, logger, plans, razorpay, chatPrompts
│   │   ├── controllers/            # Thin HTTP handlers
│   │   ├── data/                   # Shared taxonomy loader & curated target roles
│   │   ├── middleware/             # authenticate, authorize, csrfProtection, rateLimiter, validate, requirePremium, errorHandler
│   │   ├── models/                 # 15 Mongoose schemas
│   │   ├── routes/                 # Modular Express routers mounted under /api/v1
│   │   ├── services/               # Business logic, ML client, LLM provider, YouTube, payments, storage
│   │   ├── storage/                # StorageProvider & LocalStorageProvider
│   │   ├── utils/                  # AppError, apiResponse, tokens, tenant scoping, pagination
│   │   ├── validators/             # Zod 4 request validators
│   │   ├── app.js                  # Express app & raw-body webhook middleware ordering
│   │   └── server.js               # dotenv loading, DB connect, graceful shutdown
│   ├── tests/                      # 11 Jest + Supertest suites
│   ├── Dockerfile                  # Multi-stage non-root Node 22 runtime
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── ml-service/                     # Internal Python + FastAPI + scikit-learn service
│   ├── app/
│   │   ├── routes/resume.py        # /internal/v1/resumes/parse and /internal/v1/match
│   │   ├── schemas/resume.py       # Pydantic v2 request/response models
│   │   ├── services/               # parser.py, ocr.py, skills.py, matcher.py
│   │   └── main.py                 # Auth middleware, size caps, /health
│   ├── tests/test_ml_service.py    # pytest unit & endpoint tests
│   ├── Dockerfile                  # Multi-stage Python 3.12 + OCR deps + non-root user
│   ├── requirements.txt
│   ├── .dockerignore
│   └── .env.example
├── shared/
│   └── skill_taxonomy.json         # Single source of truth (78 canonical skills & aliases)
├── docs/
│   ├── api-documentation.md
│   ├── architecture.md
│   ├── database-design.md
│   └── razorpay-payments.md
├── .dockerignore
├── .gitignore
├── docker-compose.yml              # Full 3-service local container orchestration
└── README.md
```

---

## Database Architecture

All collections live in **MongoDB Atlas** via Mongoose 9 (`backend/src/models/`).

| Model | Purpose | Key Relationships |
| :--- | :--- | :--- |
| `User` | Accounts for `admin`, `recruiter`, and `candidate` roles (password hash, `tokenVersion`, status) | `organizationId` → `Organization` (required for `admin`/`recruiter`; `null` for `candidate`) |
| `Organization` | Multi-tenant employer workspaces | Referenced by `User`, `Invitation`, `Job`, `Application`, `Notification` |
| `Invitation` | Secure recruiter onboarding tokens | `organizationId` → `Organization`, `invitedBy` → `User` |
| `RefreshToken` | Hashed refresh token records for rotation and reuse detection | `userId` → `User` |
| `Job` | Job postings with status lifecycle (`draft`, `published`, `closed`, `archived`), required/preferred skills | `organizationId` → `Organization`, `createdBy`/`updatedBy` → `User` |
| `CandidateProfile` | Candidate bio, skills, education, work experience, projects, certifications, completion % | `userId` → `User` (unique), `resumeId` → `Resume` |
| `Resume` | Uploaded PDF/DOCX metadata (`storageKey` and `checksumSha256` hidden from API JSON) | `userId` → `User` |
| `Application` | Candidate applications with status enum (`submitted`, `under_review`, `shortlisted`, `interview`, `hired`, `rejected`, `withdrawn`), `statusHistory`, private `recruiterNotes` (`select: false`) | `jobId` → `Job`, `candidateId` → `User`, `organizationId` → `Organization`, `resumeId` → `Resume` |
| `Notification` | Persistent candidate notifications with sparse unique `eventKey` for deduplication | `recipientId` → `User`, `organizationId` → `Organization`, `relatedApplicationId` → `Application` |
| `ResumeAnalysis` | Parsed resume extractions, role skill-gap analysis, and TF-IDF lexical similarity results | `userId` → `User`, `resumeId` → `Resume`, `targetRole.jobId` → `Job` |
| `LearningRoadmap` | Candidate upskilling roadmaps with per-item progress (`not_started`, `learning`, `completed`) | `userId` → `User`, `analysisId` → `ResumeAnalysis` |
| `YoutubeCache` | Cached generic skill-based YouTube search responses to protect API quota | Standalone TTL/cache keyed by skill & level |
| `ChatConversation` | Persistent AI Companion threads (`career` or `study`) and message turns | `userId` → `User` |
| `StudyPlanner` | Candidate study topics with `status` (`not_started`, `revising`, `completed`), `revisionDate`, `lastRevisedAt`, `completedAt`, `notes` | `userId` → `User` |
| `Payment` | Razorpay order/payment records, `verifiedAt`, `subscriptionExpiresAt`, hidden `razorpaySignature` & `processedWebhookEventIds` | `userId` → `User` |

---

## API Documentation

Base prefix for application routes: **`/api/v1`**. Detailed guides are in [`docs/api-documentation.md`](docs/api-documentation.md) and [`docs/razorpay-payments.md`](docs/razorpay-payments.md).

### Health Checks (Backend & ML Service)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Express liveness probe |
| `GET` | `/api/health/ready` | Public | MongoDB Atlas readiness + ML/AI configuration state |
| `GET` | `http://127.0.0.1:8000/health` | Internal | FastAPI liveness probe |

### Authentication (`/api/v1/auth`)
| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `POST` | `/register/candidate` | Public |
| `POST` | `/register/recruiter` | Public (creates organization + initial `admin`) |
| `POST` | `/accept-invitation` | Public (valid invitation token) |
| `POST` | `/login` | Public |
| `POST` | `/refresh` | Cookie + CSRF-protected |
| `POST` | `/logout` | Cookie + CSRF-protected |
| `GET` / `PATCH` | `/me` | Authenticated |
| `PATCH` | `/change-password` | Authenticated |

### Organization Admin (`/api/v1/organization` — `admin` only)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` / `PATCH` | `/` | Get or update organization |
| `GET` | `/members` | List org members |
| `GET` | `/members/:id` | Get org member |
| `PATCH` | `/members/:id/status` | Activate/suspend member |
| `PATCH` | `/members/:id/role` | Change member role |
| `GET` / `POST` | `/invitations` | List or create invitations |
| `DELETE` | `/invitations/:id` | Revoke invitation |

### Jobs (`/api/v1/jobs`)
| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `GET` | `/` and `/search` | Public / Candidate (published jobs only) |
| `GET` | `/:jobId/public` | Public / Candidate |
| `GET` | `/manage` | `recruiter` / `admin` (org-scoped) |
| `POST` | `/` | `recruiter` / `admin` |
| `GET` / `PATCH` / `DELETE` | `/:jobId` | `recruiter` / `admin` (org-scoped) |
| `PATCH` | `/:jobId/status` | `recruiter` / `admin` |
| `GET` | `/:jobId/applications` | `recruiter` / `admin` |

### Candidates & Resumes
| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `GET` / `PATCH` | `/api/v1/candidates/me` | `candidate` |
| `GET` | `/api/v1/candidates/:candidateId` (and `/profile`) | `recruiter` / `admin` (only if applied to org) |
| `POST` | `/api/v1/resumes` | `candidate` (`multipart/form-data`, field `resume`) |
| `GET` | `/api/v1/resumes/me` | `candidate` |
| `GET` | `/api/v1/resumes/:resumeId` and `/:resumeId/download` | Owner or authorized org recruiter/admin |
| `DELETE` | `/api/v1/resumes/:resumeId` | `candidate` (unreferenced only) |

### Applications & Notifications
| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `POST` | `/api/v1/applications` | `candidate` |
| `GET` | `/api/v1/applications/me` | `candidate` (`recruiterNotes` stripped) |
| `GET` | `/api/v1/applications/:applicationId` | Owner or owning org recruiter/admin |
| `PATCH` | `/api/v1/applications/:applicationId/withdraw` | `candidate` |
| `PATCH` | `/api/v1/applications/:applicationId/status` | `recruiter` / `admin` |
| `PATCH` | `/api/v1/applications/:applicationId/notes` | `recruiter` / `admin` |
| `GET` | `/api/v1/notifications` | `candidate` |
| `PATCH` | `/api/v1/notifications/read-all` | `candidate` |
| `PATCH` | `/api/v1/notifications/:notificationId/read` | `candidate` |

### Resume Intelligence (`/api/v1/intelligence` — `candidate` only)
`GET /roles`, `POST /parse`, `POST /analyze`, `GET /analyses`, `GET /analyses/latest`, `GET /analyses/:analysisId`, `GET /youtube`, `POST /roadmaps`, `GET /roadmaps`, `GET /roadmaps/:roadmapId`, `PATCH /roadmaps/:roadmapId/items/:itemId`.

### Recruiter Intelligence (`/api/v1/recruiter/intelligence` — `recruiter` / `admin`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/analytics` | Org-level job stats, pipeline counts, conversion rates, privacy-safe `recentActivity` |
| `GET` | `/jobs/:jobId/rankings` | Explainable candidate ranking + filters (`skills`, `status`, `minExperience`, `minCoverage`, `minSimilarity`, `sortBy`, `sortOrder`) |
| `POST` | `/jobs/:jobId/compare` | Side-by-side comparison for 2–3 `applicationIds` in the same org & job |

### AI Companion (`/api/v1/chat` — `candidate` only)
`POST /conversations`, `GET /conversations`, `GET /conversations/:conversationId`, `POST /conversations/:conversationId/messages`, `POST /conversations/:conversationId/regenerate`, `DELETE /conversations/:conversationId`.

### Study Planner (`/api/v1/study-planner` — `candidate` only)
`GET /topics`, `POST /topics`, `PATCH /topics/:topicId`, `DELETE /topics/:topicId`.

### Payments (`/api/v1/payments`)
| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `GET` | `/plans` | `candidate` |
| `POST` | `/create-order` | `candidate` (rate-limited) |
| `POST` | `/verify` | `candidate` (rate-limited, HMAC-SHA256) |
| `POST` | `/failure` | `candidate` (rate-limited) |
| `POST` | `/webhook` | Public raw-body webhook (`x-razorpay-signature`) |

### Internal ML Service (`ml-service` — `X-Internal-API-Key` required outside `test`)
- `POST /internal/v1/resumes/parse`
- `POST /internal/v1/match`

---

## Installation and Local Setup (Windows PowerShell)

### Prerequisites
- **Node.js** (v20+ / v22 recommended; matches Docker `node:22-alpine`)
- **Python** (3.12 recommended for `requirements.txt`; local environment may use 3.14 if compatible wheels are installed)
- **MongoDB Atlas** cluster URI
- **Git**
- **Docker Desktop** *(optional, for containerized execution)*

### 1. Clone and configure environment files
```powershell
git clone https://github.com/Riya-te/TalentIQ.git
cd TalentIQ

Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
Copy-Item ml-service\.env.example ml-service\.env
```
Edit each `.env` file with your own values (keep `ML_SERVICE_API_KEY` in `backend/.env` identical to `INTERNAL_API_KEY` in `ml-service/.env`).

### 2. Start Backend
```powershell
cd backend
npm install
npm run dev
```

### 3. Start Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 4. Start ML Service
```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
*(If Windows resolves `python` to the Microsoft Store stub, invoke your installed Python executable explicitly, e.g., `py -3.12 -m venv .venv` or the full path to `python.exe`.)*

### Local Service URLs
- **Frontend:** `http://localhost:5173`
- **Backend:** `http://localhost:5000`
- **ML Service (internal):** `http://127.0.0.1:8000`

---

## Environment Variables

> **Never commit real `.env` files or secrets to Git.** All `.env` and `.env.*` files (except `.env.example`) are ignored by `.gitignore` and excluded by `.dockerignore`.

### Backend (`backend/.env`)
| Variable | Required | Example / Placeholder | Purpose |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | No | `development` | `development` \| `test` \| `production` |
| `PORT` | No | `5000` | Express server port |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Allowed CORS origin & CSRF check |
| `LOG_LEVEL` | No | `info` | `debug` \| `info` \| `warn` \| `error` |
| `MONGODB_URI` | Yes | `mongodb+srv://<user>:<pass>@<cluster>/talentiq` | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | `<random-32+-chars>` | Access token signing secret |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access JWT lifetime |
| `JWT_REFRESH_SECRET` | Recommended | `<different-random-32+-chars>` | Dedicated refresh token secret |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Refresh cookie/token lifetime |
| `ML_SERVICE_URL` | Optional | `http://127.0.0.1:8000` | Internal FastAPI base URL (`http://ml-service:8000` in Docker) |
| `ML_SERVICE_API_KEY` | Optional | `<shared-internal-secret>` | Sent as `X-Internal-API-Key` |
| `ML_SERVICE_TIMEOUT_MS` | No | `12000` | Request timeout for ML calls |
| `LLM_PROVIDER` | Optional | `gemini` | AI Companion provider |
| `LLM_API_KEY` | Optional | `<gemini-api-key>` | Server-side Gemini key |
| `LLM_MODEL` | Optional | `gemini-4-hydrogen` | Configured Gemini model |
| `LLM_BASE_URL` | Optional | `https://generativelanguage.googleapis.com/v1beta` | Gemini API base URL |
| `LLM_TIMEOUT_MS` | No | `45000` (max `90000`) | Upstream LLM timeout |
| `YOUTUBE_API_KEY` | Optional | `<youtube-data-api-v3-key>` | Server-side tutorial search key |
| `YOUTUBE_CACHE_TTL_MS` | No | `21600000` | Cache TTL (ms) |
| `RAZORPAY_KEY_ID` | Optional | `rzp_test_<key-id>` | Razorpay Test Mode key ID |
| `RAZORPAY_KEY_SECRET` | Optional | `<razorpay-key-secret>` | Razorpay secret (never sent to frontend) |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | `<razorpay-webhook-secret>` | Raw-body webhook HMAC secret |
| `STORAGE_PROVIDER` | No | `local` | Resume storage adapter (`local`; `s3` reserved) |
| `UPLOAD_DIR` | No | `uploads` | Private local upload folder |
| `MAX_UPLOAD_MB` | No | `5` | Max resume upload size (MB, capped at 25) |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Global API rate-limit window |
| `RATE_LIMIT_MAX` | No | `200` | Global max requests per window |

### ML Service (`ml-service/.env`)
| Variable | Required | Example / Placeholder | Purpose |
| :--- | :---: | :--- | :--- |
| `APP_ENV` | No | `development` | Set to `production` in Docker (fails closed without key) |
| `PORT` | No | `8000` | Uvicorn port |
| `INTERNAL_API_KEY` | Yes (non-test) | `<same-secret-as-ML_SERVICE_API_KEY>` | Internal auth header secret |
| `LOG_LEVEL` | No | `info` | Logging verbosity |

### Frontend (`frontend/.env`)
| Variable | Required | Example / Placeholder | Purpose |
| :--- | :---: | :--- | :--- |
| `VITE_API_BASE_URL` | No | `http://localhost:5000/api/v1` | Browser-reachable Express API URL (**never put secrets in `VITE_*`**) |

---

## Docker Setup

The repository includes separate multi-stage, **non-root** Dockerfiles for all three services and a root `docker-compose.yml`:

- **`frontend/Dockerfile`:** `node:22-alpine` build → `nginxinc/nginx-unprivileged:1.27-alpine` runtime (`nginx` user, port `8080`, host `5173:8080`), SPA fallback in `frontend/nginx.conf`, `wget` health check.
- **`backend/Dockerfile`:** `node:22-alpine` (`npm ci --omit=dev`), `node` user, includes `shared/skill_taxonomy.json`, writable `/app/uploads` backed by named volume `talentiq_uploads`, Node `fetch` health check on `/api/health`.
- **`ml-service/Dockerfile`:** `python:3.12-slim` multi-stage venv, installs `tesseract-ocr`, `tesseract-ocr-eng`, and `poppler-utils`, `appuser` non-root user, includes `shared/skill_taxonomy.json`, Python `urllib` health check on `/health`. **Internal-only** (`expose: "8000"`, no host port mapping).
- **Network:** Shared bridge network `talentiq_net` with `backend` calling `http://ml-service:8000`.
- **Secrets:** Excluded via root and service `.dockerignore` files; loaded at runtime via `env_file`.

Ensure **Docker Desktop** is running and both `backend/.env` and `ml-service/.env` exist with matching `ML_SERVICE_API_KEY` / `INTERNAL_API_KEY`, then run:

```powershell
# Validate Compose YAML
docker compose config --quiet

# Build images and start all services
docker compose up --build -d

# Check container status and health
docker compose ps

# Follow logs
docker compose logs -f

# Stop services (preserves talentiq_uploads volume)
docker compose down
```

---

## Security

- **Authentication:** Short-lived JWT access tokens kept in JS memory (never `localStorage`/`sessionStorage`) paired with hashed, rotating `HttpOnly` refresh cookies (`talentiq_rt`) with reuse detection and `tokenVersion` revocation (excluded from serialized API responses).
- **CSRF Protection:** `csrfProtection` middleware checks `Origin`/`Referer` (and `X-Requested-With` in production) on cookie-based `/refresh` and `/logout` routes.
- **RBAC & Multi-Tenancy:** `authenticate` loads the live user and organization from MongoDB; `authorize(...)` restricts routes by role; `scopeToOrganization()` scopes recruiter/admin queries strictly to `req.user.organizationId` (never trusting client-supplied `organizationId`, `role`, or `userId`).
- **Privacy:** Private `recruiterNotes`, `storageKey`, `checksumSha256`, `passwordHash`, `tokenVersion`, `razorpaySignature`, and `processedWebhookEventIds` are excluded from unauthorized responses and logs.
- **Validation & Limits:** Zod 4 `.strict()` schemas, Helmet headers, conservative JSON body limits, Multer binary-signature PDF/DOCX checks, path-traversal protection in `LocalStorageProvider`, and dedicated rate limiters on auth, chat, YouTube, and payment endpoints.
- **Internal ML Auth:** `ml-service` enforces constant-time `X-Internal-API-Key` comparison (`hmac.compare_digest`) and fails closed with `503` in non-test environments if unset.
- **Payments:** Server-side INR paise pricing, constant-time HMAC-SHA256 verification (`crypto.timingSafeEqual`) for both Checkout and raw-body webhooks, amount/currency validation, and idempotency guards.
- **Secret Redaction:** `backend/src/config/logger.js` redacts passwords, JWTs, API keys, webhooks, and signatures from structured logs.

---

## Testing

The repository includes automated tests across all three services (run each from the workspace root or its service folder):

```powershell
# Backend Jest + Supertest (11 suites in backend/tests/)
npm --prefix backend test
npm --prefix backend test -- --detectOpenHandles

# Frontend ESLint, Markdown rendering tests (node:test), and production build
npm --prefix frontend run lint
npm --prefix frontend run test:markdown
npm --prefix frontend run build

# ML service pytest (run from inside ml-service/)
cd ml-service
pytest -v

# Docker Compose validation
docker compose config --quiet
```

Backend test suites under `backend/tests/`: `foundation.test.js`, `health.test.js`, `auth.test.js`, `phase3.test.js`, `intelligence.test.js`, `mlClient.test.js`, `chat.test.js`, `studyPlanner.test.js`, `recruiterIntelligence.test.js`, `notifications.test.js`, and `payment.test.js`.

*(Note: This README update is documentation-only; tests were not re-executed as part of writing this file.)*

---

## Planned Deployment Architecture

> **Status: Planned (not yet deployed).** No live production deployment URLs exist yet.

| Component | Planned Host | Production Notes |
| :--- | :--- | :--- |
| **Frontend** | Vercel | Configure `VITE_API_BASE_URL` to the production HTTPS backend URL (`https://<api-domain>/api/v1`). |
| **Backend API** | Docker-compatible hosting | Set `NODE_ENV=production`, strong `>=32`-char JWT secrets, HTTPS `CLIENT_URL` matching the Vercel domain, `ML_SERVICE_URL` pointing to the private ML service, and production Razorpay Live keys only after account approval. |
| **ML Service** | Docker-compatible hosting | Deploy on a private network (never publicly exposed), set `APP_ENV=production` and matching `INTERNAL_API_KEY`. |
| **Database** | MongoDB Atlas | Restrict network access / IP allowlist and use dedicated least-privilege database credentials. |
| **File Storage** | AWS S3 *(planned)* | Replace `LocalStorageProvider` behind the existing `StorageProvider` interface for ephemeral container filesystems. |

---

## Future Improvements

The following items are **planned enhancements** not yet implemented:
- AWS S3 adapter implementing the existing `StorageProvider` interface for durable cloud resume storage.
- Semantic resume-job matching using lightweight embeddings alongside TF-IDF once evaluation data is curated.
- Live Mode Razorpay activation and webhook registration after business approval (plus optional recurring subscriptions).
- In-app interview scheduling and email notifications alongside persistent MongoDB notifications.
- CI/CD pipeline automating backend Jest, frontend lint/build, ML `pytest`, and Docker image builds.
- Dedicated `docs/screenshots/` captures linked in the Screenshots section.

---

## Contributing and License

### Contributing
1. Fork the repository and create a feature branch from `main`.
2. Keep changes modular across `frontend/`, `backend/`, and `ml-service/` without committing `.env` files, uploads, or credentials.
3. Add or update relevant tests and run backend Jest, frontend ESLint/build, and ML `pytest` before opening a pull request.

### License
No repository `LICENSE` file has been specified yet. *(Note: `backend/package.json` contains npm's default `"license": "ISC"` metadata, which should be reconciled when choosing an official project license.)*
