# ResolveIQ — End-to-End 4-Role Test Report

## 1. Test Scope (`backend/tests/role-simulation-e2e.test.js`)
Simulates the complete synthetic **MB-204** (`10.00mm ±0.10mm`, `10.24mm` observed, `120` rejected) lifecycle across all four canonical roles:
- `admin` (`admin@resolveiq.demo`)
- `quality_manager` (`quality@resolveiq.demo`)
- `production_manager` (`production@resolveiq.demo`)
- `inspection_engineer` (`inspection@resolveiq.demo`)

## 2. Verified Assertions
- **Case Visibility & Assignment:** Unassigned `production_manager` and `inspection_engineer` blocked (`403 CASE_ACCESS_DENIED`); assigning to `inspection_engineer` grants `200` read access.
- **Evidence Upload RBAC:** `production_manager` blocked (`403 FORBIDDEN`); `inspection_engineer` and `quality_manager` upload `inspection.csv` and `complaint.pdf` (`201`).
- **AI Orchestration & Persisted Findings:** `quality_manager` executes `POST /run-workflow` (`201`) and verifies persisted findings via `GET /investigation` (`200`).
- **RCA & Human Review:** `quality_manager` generates and validates RCA (`201`); `inspection_engineer` blocked from human review (`403`); `quality_manager` marks causes `human_verified` (`201`).
- **CAPA & Self-Approval Prevention:** `quality_manager` generates and submits CAPA plan; self-approval by `quality_manager` is **blocked (`403 SELF_APPROVAL_PROHIBITED`)**; `admin` approves (`200`).
- **Action Execution, Verification, 8D & Closure:** After case handoff, `production_manager` executes actions (`start`, `progress`), `quality_manager` uploads completion evidence (`201`), `production_manager` submits for verification (`200`), `quality_manager` verifies effectiveness (`passed`, `200`), prepares D0–D8 report (`201`), and closes the case (`200`, `status: 'closed'`).
