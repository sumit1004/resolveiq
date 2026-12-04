# ResolveIQ — Phase 3 Workflow & Architecture

## 1. Architecture Overview

ResolveIQ is a modular monolith Autonomous Supplier Quality Recovery System:

- **Frontend:** React + Vite + JavaScript + standard CSS (`frontend/`)
- **Backend:** Node.js + Express.js (`backend/`)
- **Database:** MySQL 8 (`backend/migrations/001`–`012`, 35 tables)
- **AI Runtime:** Centralized Google Gemini provider (`@google/genai`) with Zod structured schema validation, deterministic fallback/calibration, and token/cost estimation (`backend/src/agents/`)
- **Testing:** Node.js built-in test runner (`node --test`)

---

## 2. End-to-End Phase 3 Workflow

```mermaid
flowchart TD
    A["Case Created (MB-204)"] --> B["Upload Evidence (CSV/PDF/TXT)"]
    B --> C["Deterministic Extraction"]
    C --> D["Intake & Triage Agent (Phase 2C)"]
    D --> E["Evidence Investigator Agent (Phase 2D)"]
    E --> F["Root Cause Analysis Agent (Phase 3A)"]
    F --> G["Root Cause Validation & Calibration (Phase 3B)"]
    G --> H{"Human RCA Review"}
    H -->|Approved| I["Action Planner Agent (Phase 3C)"]
    I --> J{"Human Action Plan Approval (Phase 3D)"}
    J -->|Approved| K["Action Execution & Evidence Submission (Phase 3E)"]
    K --> L{"Human Verification"}
    L -->|Verified| M["8D Report & Case Closure"]
    B -->|New/Contradicting Evidence| N["Re-Investigation & Stale Flagging"]
    N --> F
```

---

## 3. Agent Responsibilities & Human Approval Boundaries

| Stage | Agent / Component | AI Can Do | AI Must Never Do (Human Gate) |
|---|---|---|---|
| **2C: Intake & Triage** | `intakeTriageAgent` | Classify severity, supplier impact, 8D urgency, summary | Override RBAC or approve containment |
| **2D: Investigation** | `evidenceInvestigatorAgent` | Synthesize findings, citations, contradictions, gaps | Fabricate evidence or delete source files |
| **3A: Root Cause Analysis** | `rootCauseAgent` | Generate Five Whys, 6M Fishbone, occurrence/escape causes | Declare final root cause without validation |
| **3B: RCA Validation** | `rcaValidationAgent` | Calibrate confidence, score supporting/contradicting evidence | Auto-approve RCA (`approved` requires QM/Admin) |
| **3C: Action Planner** | `actionPlannerAgent` | Draft immediate containment, corrective, preventive actions | Auto-approve or execute actions (`draft` only) |
| **3D: Approval & Governance** | Human Approval Service | N/A (human-only) | QM/Admin must explicitly `approve`, `reject`, or `request_changes` |
| **3E: Execution & 8D** | Execution & Compliance Service | N/A (human-only) | Assign owners, upload completion evidence, verify, close 8D |

---

## 4. Case Lifecycle State Transitions

1. `open` → `triage_in_progress` → `triaged`
2. `triaged` → `investigating` → `investigation_complete`
3. `investigation_complete` → `rca_in_progress` → `rca_complete`
4. `rca_complete` → `action_planning` → `awaiting_approval`
5. `awaiting_approval` → `actions_approved` → `execution_in_progress`
6. `execution_in_progress` → `verification_in_progress` → `closed` (once all required 8D disciplines and action verifications pass)

---

## 5. Database Schema (Migrations 001–012)

- `001_initial_schema.sql`: Core users, roles, audit logs
- `002_auth_sessions.sql`: Refresh/session tokens
- `003_cases_evidence_activity.sql`: Quality cases, evidence files, case activity
- `004_agent_infrastructure.sql`: Agent runs, tool invocations, prompt tracking
- `005_evidence_extraction.sql`: Extracted text/metrics/tables from evidence
- `006_triage_results.sql`: Intake & triage outputs
- `007_evidence_investigation.sql`: Investigation versions, findings, source references
- `008_root_cause_analysis.sql`: RCA versions, Five Whys, Fishbone, cause candidates
- `009_rca_validation.sql`: Validation runs, calibrated confidence, human RCA reviews
- `010_action_plans.sql`: Action plan versions, corrective/preventive/containment actions
- `011_action_approval_governance.sql`: Action plan reviews, item approvals, revision/stale tracking
- `012_execution_compliance_8d.sql`: Action assignments, progress updates, completion evidence, verifications, 8D report & closure

---

## 6. Key API Endpoints

- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Cases & Evidence:** `POST /api/cases`, `POST /api/cases/:id/evidence`, `POST /api/cases/:id/evidence/:evidenceId/extract`
- **Phase 2 Agents:** `POST /api/cases/:id/triage`, `POST /api/cases/:id/investigate`
- **Phase 3A/3B RCA:** `POST /api/cases/:id/rca`, `GET /api/cases/:id/rca`, `POST /api/cases/:id/rca/validate`, `POST /api/cases/:id/rca/review`
- **Phase 3C/3D Actions & Approval:** `POST /api/cases/:id/action-plans`, `GET /api/cases/:id/action-plans`, `POST /api/cases/:id/action-plans/:planId/submit`, `POST /api/cases/:id/action-plans/:planId/review`
- **Phase 3E Execution & 8D:** `POST /api/actions/:actionId/assign`, `POST /api/actions/:actionId/start`, `POST /api/actions/:actionId/progress`, `POST /api/actions/:actionId/evidence`, `POST /api/actions/:actionId/request-verification`, `POST /api/actions/:actionId/verify`, `GET /api/cases/:id/8d`, `POST /api/cases/:id/close`
