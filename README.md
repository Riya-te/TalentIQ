# TalentIQ — AI-Powered Recruitment & Candidate Intelligence Platform

![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.3-000000?logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9.13-47A248?logo=mongodb&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-TEST_MODE-02042B?logo=razorpay&logoColor=white)

TalentIQ is a multi-tenant recruitment SaaS platform that connects candidates, recruiters, organization admins, and platform owners through structured hiring workflows, explainable Python ML matching, technical assessments, and Gemini-powered career guidance.

- **Repository:** https://github.com/Riya-te/TalentIQ
- **Frontend Deployment (Vercel):** https://talent-iq-one-dun.vercel.app
- **Payment Status:** Razorpay is strictly configured in **TEST MODE** (no real customer charges).

---

## 1. Project Overview

Traditional hiring portals act as basic job-listing forms: candidates receive little feedback on why their resume fits or misses a role, while recruiters screen unstructured PDF/DOCX files manually across disconnected tools.

TalentIQ solves this by combining:
- **Multi-tenant recruitment operations** with strict `organizationId` isolation and role-based access control.
- **Explainable AI/ML** via an internal Python FastAPI service and a shared canonical skill taxonomy (`shared/skill_taxonomy.json`) separating rule-based skill coverage from TF-IDF lexical similarity.
- **Dual-purpose candidate readiness** through resume intelligence, YouTube learning recommendations, a persistent study planner, technical assessments, and a dual-mode Gemini AI Companion.

---

## 2. Key Features

### AI Intelligence
- **Resume parsing & skill extraction:** PDF/DOCX extraction (paragraphs, tables, headers, footers) via FastAPI with Node.js fallback and optional Tesseract OCR for scanned PDFs.
- **Candidate-job matching & ranking:** TF-IDF vectorization and cosine similarity with top overlapping terms and separate required/preferred skill coverage.
- **Skill gap analysis:** Compares resume evidence against curated roles or published jobs, paired with cached YouTube Data API v3 learning recommendations.
- **AI Companion:** Dual-mode Gemini assistant (**Career Assistant** grounded in authorized candidate resume data; **Study Assistant** isolated for academic prep) with Markdown, table, and code highlighting.

### Recruitment Management
- **Jobs & applications:** Organization-scoped job creation, publishing, application tracking, status history, and idempotent candidate notifications.
- **Shortlisting & comparison:** Multi-criteria candidate filtering and side-by-side comparison in Recruiter Intelligence.
- **Technical assessments & automated scoring:** Timed MCQ assessments, mandatory question-bank review, randomized attempts, and server-side grading without exposing answer keys.
- **Interviews & feedback:** Round scheduling, candidate schedule view, and strictly private internal interview feedback (`select: false` on candidate endpoints).

### Subscriptions & Merit Discounts
- **Candidate Premium:** Optional `₹199 / 30 days` plan (core job search and applications remain free).
- **Merit-based discounts:** Scoring on **TalentIQ AI Skill Assessments** issues single-use discount coupons (`90–100%: 30%`, `80–89%: 20%`, `70–79%: 10%`). Company hiring assessments never generate platform discount coupons.
- **Razorpay (TEST MODE):** Server-side order creation, HMAC signature verification, idempotent webhook handling, and payment history.

---

## 3. Four Role-Based Dashboards

| Role | Route Prefix | Core Responsibilities |
| :--- | :--- | :--- |
| **Super Admin** | `/super-admin/*` | Platform overview, organization approval/oversight, users, subscriptions, live vs. TEST MODE financials, AI/infra usage & cost tracking, global Platform Assessments library governance, security audit logs, and platform settings. |
| **Organization Admin** | `/admin/*` | Company profile, team members, recruiter invitations, **6 granular recruiter permission toggles**, hiring/assessment policies, read-only **Hiring Oversight** (with optional draft publish approval), org reports, and read-only billing status. |
| **Recruiter** | `/recruiter/*` | Primary owner of daily hiring: permission-gated jobs & pipeline, candidate ranking, **custom questions & org assessments** (optionally reusing approved global questions), candidate assignments, interview scheduling & private feedback, and recruiter reports. |
| **Candidate** | `/candidate/*` | Profile, resume management, Resume Intelligence, **A. TalentIQ AI Skill Assessments** (merit discounts) & **B. Recruiter-Assigned Hiring Assessments** (hiring only), AI Companion, job search, applications, My Interviews, and Premium Plan. |

---

## 4. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide React, `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js` |
| **Backend** | Node.js, Express 5 (CommonJS), Zod 4, Helmet, CORS, `express-rate-limit`, Multer |
| **Database** | MongoDB Atlas, Mongoose 9 |
| **AI / ML** | Python, FastAPI, Pydantic 2, scikit-learn (TF-IDF + cosine similarity), `pypdf`, `python-docx`, `pdf2image`, `pytesseract`, Pillow, Google Gemini Developer API, YouTube Data API v3 |
| **Auth & Payments** | JWT access tokens, `HttpOnly` refresh cookies, `bcryptjs`, RBAC & tenant isolation middleware, Razorpay SDK (`TEST MODE`) |
| **Cloud & Deployment** | Docker & Docker Compose, Nginx (frontend container), Vercel Services (`vercel.json`), Vercel Blob Private Store (`@vercel/blob`) / local resume storage |
| **Testing & Tooling** | Jest 30, Supertest 7, Node built-in test runner (`node --test`), Pytest, httpx, ESLint 10 |

---

## 5. System Architecture

```mermaid
flowchart TB
    subgraph Users["Role-Based Users"]
        C["Candidate"]
        R["Recruiter"]
        OA["Organization Admin"]
        SA["Super Admin"]
    end

    FE["React 19 + Vite Frontend<br/>(SPA + Role-Protected Dashboards)"]
    API["Node.js + Express 5 Backend<br/>(REST API /api/v1, Auth, RBAC, Tenant Isolation)"]

    subgraph Data["Persistence & Storage"]
        DB[("MongoDB Atlas<br/>(Mongoose 9)")]
        ST["Modular Resume Storage<br/>(Local Disk / Vercel Blob)"]
    end

    subgraph Services["Connected Services"]
        ML["Python FastAPI ML Service<br/>(Internal-only: Resume Parse, OCR, TF-IDF Match)"]
        TAX["Shared Skill Taxonomy<br/>(shared/skill_taxonomy.json)"]
        AI["Google Gemini API<br/>(AI Companion & Question Generation)"]
        YT["YouTube Data API v3<br/>(Cached Learning Proxy)"]
        RP["Razorpay<br/>(TEST MODE Payments & Webhooks)"]
    end

    C & R & OA & SA --> FE
    FE -->|"HTTPS / JSON + HttpOnly Cookie"| API
    API --> DB
    API --> ST
    API -->|"X-Internal-API-Key"| ML
    API --> AI
    API --> YT
    API --> RP
    TAX -.-> API
    TAX -.-> ML
```

---

## 6. Recruitment Workflow & Reporting Hierarchy

### Hiring Flow
```text
Organization registers
  → Organization Admin invites & configures recruiter permissions
  → Recruiter creates & publishes jobs
  → Candidate applies with resume
  → Recruiter evaluates candidate (AI matching + optional org assessment)
  → Interview scheduled & private feedback recorded
  → Hiring decision (status update triggers candidate notification)
```

### Reporting Hierarchy
- **Recruiter** (`/recruiter/reports`): Personal jobs managed, applications received, shortlisted/hired outcomes, assessment completion rate, and interviews completed.
- **Organization Admin** (`/admin/reports`, `/admin/hiring-oversight`): Organization-scoped recruiter productivity, job pipeline stats, recruiter-created assessments, completion rates, and candidate score summaries (excludes answer keys & private interview feedback).
- **Super Admin** (`/super-admin/organizations`): Consolidated platform-wide aggregated counts across all organizations plus financial, usage, and audit reports.

---

## 7. Project Structure

```text
TalentIQ/
├── frontend/                     # React 19 + Vite SPA
│   ├── public/                   # Static assets (icons, hero video, marketing images)
│   ├── src/
│   │   ├── components/           # Layout, guards, notifications, shared UI
│   │   ├── context/              # AuthContext, ToastContext
│   │   ├── pages/                # public/, candidate/, recruiter/, admin/, superAdmin/, shared/
│   │   ├── services/             # Axios API service modules
│   │   ├── utils/                # Catalogs, formatters, constants
│   │   └── App.jsx               # Role-based routing
│   ├── tests/                    # Auth security & Markdown unit tests
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   └── .env.example
├── backend/                      # Express 5 REST API (CommonJS)
│   ├── src/
│   │   ├── config/               # Env validation (Zod), DB, logger, assessment catalog
│   │   ├── controllers/          # Request/response handlers
│   │   ├── middleware/           # Auth, RBAC, recruiter permissions, rate limiter, errors
│   │   ├── models/               # Mongoose schemas (User, Org, Job, Application, Assessment, Interview, etc.)
│   │   ├── routes/               # /api/v1 routers
│   │   ├── services/             # Business logic, ML client, Gemini, storage, payments, reports
│   │   ├── storage/              # Modular storage providers (local, Vercel Blob)
│   │   ├── validators/           # Zod request schemas
│   │   ├── app.js                # Express app factory
│   │   ├── server.js             # Local/container HTTP entrypoint
│   │   └── vercel.js             # Serverless entrypoint (Vercel Services)
│   ├── tests/                    # Jest + Supertest suites (21 suites)
│   ├── Dockerfile
│   └── .env.example
├── ml-service/                   # Internal Python FastAPI ML microservice
│   ├── app/
│   │   ├── routes/               # Health & /internal/v1 parse/match endpoints
│   │   ├── schemas/              # Pydantic models
│   │   ├── services/             # PDF/DOCX/OCR extraction, TF-IDF matcher
│   │   └── main.py
│   ├── tests/                    # Pytest suite
│   ├── Dockerfile
│   ├── Dockerfile.vercel
│   ├── requirements.txt
│   └── .env.example
├── shared/
│   └── skill_taxonomy.json       # Single source of truth for canonical skills & aliases
├── docker-compose.yml            # Local multi-container orchestration
└── vercel.json                   # Vercel Services routing (frontend, backend, ML container)
```

---

## 8. Local Setup

### Prerequisites
- Node.js 20+ and npm
- Python 3.11+
- MongoDB Atlas connection string
- Optional: Docker Desktop (for containerized execution)

### 1. Configure Environment Variables
Copy each example file and fill in your local values (never commit real `.env` files or secrets):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp ml-service/.env.example ml-service/.env
```

Ensure `ML_SERVICE_API_KEY` in `backend/.env` matches `INTERNAL_API_KEY` in `ml-service/.env`. Use `rzp_test_*` keys for Razorpay **TEST MODE**.

### 2. Run the Services Locally

**ML Service (FastAPI — port `8000`):**
```bash
cd ml-service
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Backend API (Express — port `5000`):**
```bash
cd backend
npm install
npm run dev
```

**Frontend (Vite — port `5173`):**
```bash
cd frontend
npm install
npm run dev
```

### 3. Run with Docker Compose
```bash
docker compose config
docker compose up --build
```
Docker Compose exposes the frontend on `http://localhost:5173` and backend on `http://localhost:5000`, while keeping `ml-service` internal-only on the `talentiq_net` network with persistent uploads in a named volume (`talentiq_uploads`).

### 4. Tests & Build Verification
```bash
# Backend (Jest + Supertest)
cd backend && npm test -- --detectOpenHandles

# Frontend unit tests, lint & production build
cd frontend
node --test tests/authSecurity.test.js tests/markdown.test.js
npm run lint
npm run build

# ML Service (Pytest)
cd ml-service && pytest
```

> **Note:** Latest verified run passed **21/21 backend Jest suites (162/162 tests)**, **13/13 frontend unit tests**, **ESLint (0 errors)**, and the **Vite production build**.

---

## License

ISC (per `backend/package.json`). This repository is currently maintained for portfolio, demonstration, and evaluation purposes.
