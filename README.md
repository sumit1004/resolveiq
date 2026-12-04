# ResolveIQ — Supplier Quality Recovery System

ResolveIQ is an AI-powered Supplier Quality Recovery System for manufacturing companies to investigate supplier quality complaints, organize evidence, identify root causes, manage corrective actions, and prepare 8D reports.

> **Phase 1 Status:** Complete foundation including MySQL UUID schema, HTTP-only cookie sessions with CSRF protection, 4-role RBAC, complaint case management (`RIQ-YYYY-XXXXXX`), secure PDF/CSV evidence storage, activity history, and a responsive React + pure CSS B2B interface. AI specialists will be enabled in Phase 2+.

## Technology Stack

- **Frontend:** React 18, Vite, JavaScript (ES modules), React Router, Pure Standard CSS, `lucide-react`, Fetch API
- **Backend:** Node.js, Express.js, JavaScript (ES modules), `mysql2`, `dotenv`, `cors`, `helmet`, `express-rate-limit`, `zod`, `bcryptjs`, `multer`
- **Database:** MySQL 8+ (InnoDB, `utf8mb4_unicode_ci`, `CHAR(36)` UUID primary keys)

## Prerequisites

- Node.js v20+ (tested on v24.15.0)
- npm v10+
- MySQL Server 8.0+

## Installation

```bash
cd backend
npm install

cd ../frontend
npm install
```

## Environment Setup

1. Copy `.env.example` to `.env` at the repository root:
   ```bash
   cp .env.example .env
   ```
2. Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `SESSION_SECRET` (min 16 chars), `FRONTEND_URL`, and `STORAGE_PATH`.

## Database Setup, Migrations & Seeding

1. Create the MySQL database:
   ```sql
   CREATE DATABASE IF NOT EXISTS resolveiq CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Run connectivity check, migrations, and demo seed from `backend/`:
   ```bash
   npm run db:check
   npm run db:migrate
   npm run db:seed
   ```

## Development & Production Commands

- **Backend Dev:** `cd backend && npm run dev` (http://localhost:5000)
- **Backend Tests (Deterministic):** `cd backend && RUN_LIVE_GEMINI_TEST=false npm test`
- **Backend Tests (Opt-In Live Gemini):** `cd backend && RUN_LIVE_GEMINI_TEST=true npm test`
- **Frontend Dev:** `cd frontend && npm run dev` (http://localhost:5173)
- **Frontend Production Build:** `cd frontend && npm run build`

## Roles & Permissions

- `admin`: Workspace user management, all cases, evidence, approvals, reports.
- `quality_manager`: Create/manage/assign cases, upload/review evidence, status transitions, reports.
- `production_manager`: View assigned cases and evidence, update assigned actions.
- `inspection_engineer`: View assigned cases, upload/download inspection evidence.

## File Storage

- Evidence uploads (`.pdf`, `.csv`) are validated by extension, MIME type, magic-byte/binary signature, size (`MAX_UPLOAD_MB`), and SHA-256 duplicate hash.
- Files are stored outside the public frontend root under `STORAGE_PATH/cases/<caseId>/<uuid>.<ext>` and downloaded only through authenticated, case-authorized API routes.

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Conventions](docs/api-conventions.md)
- [Tool Registry](docs/tool-registry.md)
- [Backend & Gemini Setup](backend/README.md)
- [Phase 1 Completion Report](docs/phase-1-completion-report.md)
- [Phase 2 Completion Report](docs/phase-2-completion-report.md)
- [Phase 3A Completion Report](docs/phase-3a-completion-report.md)
- [Phase 3B Completion Report](docs/phase-3b-completion-report.md)
- [Phase 3C Completion Report](docs/phase-3c-completion-report.md)
- [Phase 3D Completion Report](docs/phase-3d-completion-report.md)
- [Phase 3E Completion Report](docs/phase-3e-completion-report.md)
- [Phase 3F Completion Report (Release Readiness)](docs/phase-3f-completion-report.md)
- [Phase 3 Workflow Architecture](docs/PHASE_3_WORKFLOW.md)
- [Demo Runbook (MB-204)](docs/DEMO_RUNBOOK.md)
- [Security Review](docs/SECURITY_REVIEW.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)

## Demo Execution (Synthetic MB-204 Workflow)

1. Start backend (`cd backend && npm run dev`) and frontend (`cd frontend && npm run dev`).
2. Sign in as `quality@resolveiq.demo` (default seeded password `ResolveIQ@2026!`).
3. Open **Complaints** -> **Create Complaint** (or open seeded case `RIQ-2026-000001`).
4. Upload synthetic fixtures from `demo-data/` (`complaint.pdf`, `inspection.csv`, `production.csv`).
5. Click **Run Full Investigation** in the Investigation Workspace to execute Intake & Triage + Evidence Investigation.
6. Upload `demo-data/calibration.pdf` and click **Re-run Full Workflow** to verify adaptive re-investigation and preserved history.
7. Open **Root Cause Analysis** (`/root-cause/:caseId`) and click **Generate RCA** to produce evidence-grounded Five Whys, 6M Fishbone, and Occurrence vs Escape cause candidates.
8. Click **Validate Causes** to run independent Occurrence vs Escape validation & confidence calibration, then use **Mark Human Verified** / **Mark Human Rejected** (with mandatory justification) as Quality Manager.
9. Open **Action Planner** (`/actions/:caseId`) and click **Generate Draft Plan** to produce evidence-grounded containment, corrective, preventive, escape-prevention, and verification recommendations.
10. Click **Submit for Approval**, then sign in as an authorized reviewer (`admin` or another `quality_manager` per self-approval policy) and open **Approval Center** (`/approvals`) or `/actions/:caseId` to approve, reject, or request changes with mandatory justification.
11. Assign approved actions to an owner, start work, post progress updates, upload completion evidence, verify effectiveness (`passed`/`failed`/`inconclusive`), prepare the 8D Report (`/reports/:caseId`), and close the case once D0–D7 are complete.
