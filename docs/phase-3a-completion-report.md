# ResolveIQ — Phase 3A Completion Report
## Root Cause Analysis Engine

## 1. Files Created & Modified

### Created
- `database/migrations/008_root_cause_analysis.sql`
- `backend/src/agents/schemas/rcaSchemas.js`
- `backend/src/services/rcaService.js`
- `backend/src/agents/specialists/rootCauseAgent.js`
- `backend/tests/rca.test.js`
- `docs/phase-3a-completion-report.md`

### Modified
- `backend/src/agents/prompts/promptRegistry.js` (added `root_cause_analysis` prompt `v1.0.0`)
- `backend/src/agents/agentRegistry.js` (wired `root_cause_planner` to `root_cause_analysis` prompt & `rcaOutputSchema`)
- `backend/src/agents/orchestrator.js` (dispatches `root_cause_planner` runs to `runRootCauseAgent`)
- `backend/src/validators/caseValidators.js` (added `rcaVersionParamSchema`)
- `backend/src/controllers/caseController.js` (added `runCaseRca`, `getCaseRca`, `listCaseRcaVersions`, `getCaseRcaVersion`)
- `backend/src/routes/caseRoutes.js` (added `POST /api/cases/:id/rca`, `GET /api/cases/:id/rca`, `GET /api/cases/:id/rca/versions`, `GET /api/cases/:id/rca/versions/:version`)
- `backend/tests/agent-infrastructure.test.js` (updated Phase 2A foundation flow test to target `execution_compliance`)
- `frontend/src/services/agent.service.js` (added RCA API request helpers)
- `frontend/src/routes/AppRoutes.jsx` (added `/root-cause/:caseId`)
- `frontend/src/pages/Investigation.jsx` (added link to `/root-cause/:caseId`)
- `frontend/src/pages/RootCause.jsx` (built full RCA workspace: overview, Five Whys, 6M Fishbone, Occurrence vs Escape causes, evidence citations, version history, loading/empty/insufficient-evidence/error states)
- `README.md` (updated documentation links and MB-204 demo instructions)

## 2. Migration & Database Schema

Migration `008_root_cause_analysis.sql` creates 5 normalized InnoDB tables (`utf8mb4_unicode_ci`):
1. `rca_versions` — versioned RCA snapshots per case (`UNIQUE (case_id, version_number)`), storing `analysis_status` (`completed` | `insufficient_evidence`), `problem_statement`, `summary`, `overall_confidence`, `observed_facts_json`, `assumptions_json`, `missing_information_json`, `causal_paths_json`, `investigation_version_id`, `agent_run_id`, and `created_by`.
2. `rca_five_whys` — structured Five Whys steps (`sequence_number` 1–5, `path_label`, nullable `proposed_answer` for incomplete chains, `validation_status`, `is_hypothesis`, `supporting_evidence_json`, `contradicting_evidence_json`, `missing_information_json`).
3. `rca_fishbone_causes` — 6M Fishbone causes (`Man`, `Machine`, `Method`, `Material`, `Measurement`, `Environment`), supporting empty categories and multiple causes per category.
4. `rca_cause_candidates` — separated `occurrence` (production) and `escape` (inspection/QC) cause candidates with `grounding_type`, `validation_status`, `supporting_evidence_json`, `contradicting_evidence_json`, and `evidence_gaps_json`.
5. `rca_evidence_references` — normalized referential link table (`evidence_id` FK -> `evidence_files(id)` ON DELETE RESTRICT).

## 3. API Contracts

All endpoints require authentication (`requireAuth`), case-level access (`caseService.getCaseById`), and standardized error handling:
- `POST /api/cases/:id/rca` — `requireCsrf`, `PERMISSIONS.INVESTIGATION_RUN`. Checks case eligibility (`status !== 'closed'`), executes `root_cause_planner` agent via `orchestrator.executeAgentRun`, validates all cited `evidenceId`s, persists a new immutable RCA version inside a transaction, and returns `201` with `{ run, latestVersion, versions }`.
- `GET /api/cases/:id/rca` — `PERMISSIONS.RCA_VIEW`. Returns `{ latestVersion, versions }`.
- `GET /api/cases/:id/rca/versions` — `PERMISSIONS.RCA_VIEW`. Returns `{ versions }`.
- `GET /api/cases/:id/rca/versions/:version` — `PERMISSIONS.RCA_VIEW`. Returns `{ version }`.

## 4. Agent Workflow, Prompt & Schema Design

- `runRootCauseAgent` executes in 3 bounded steps:
  1. Gathers case details, evidence inventory, extracted chunks (bounded to 6 files x 15 chunks x 450 chars), and Phase 2 investigation findings/contradictions/open evidence requests.
  2. Calls centralized `geminiProvider` (`gemini-3.5-flash-lite`) via `executeWithStructuredRetry` with `promptRegistry.getPrompt('root_cause_analysis')` and `rcaOutputSchema` (Zod). Document chunks are wrapped in `<untrusted_document_data>` delimiters.
  3. Persists a new `rca_versions` record via `rcaService.saveRcaVersion` (rejecting any non-existent or cross-case `evidenceId` with `400 INVALID_SOURCE_REFERENCE`, and never allowing AI to set `human_verified` or auto-close/approve).

## 5. Verification Results

- **Backend Test Suite (`npm test`):** **31/31 passed** across 10 suites (`fail 0`).
- **Live MySQL (`8.0.46`, `resolveiq`):** **21 tables**, **45 foreign keys**, all 8 migrations (`001`–`008`) applied, transaction rollback verified (`ROLLBACK_VERIFIED: true`).
- **Frontend Production Build (`npm run build`):** Passed cleanly (`vite build`).
- **Security Review:** Backend-only `GEMINI_API_KEY`, CSRF + RBAC + case isolation enforced on all RCA routes, untrusted document delimiters + prompt-injection rules, backend referential validation of all `evidenceId`s, and sanitized `AgentError` responses.

## 6. Known Limitations & Manual Verification Steps

- Automated tests mock Gemini responses for deterministic CI execution. Live Gemini execution (`tests/gemini.live.test.js`) requires running outside a network-restricted sandbox with a valid `GEMINI_API_KEY`.
- **Manual Verification:**
  1. Start backend (`cd backend && npm run dev`) and frontend (`cd frontend && npm run dev`).
  2. Sign in as `quality@resolveiq.demo`, open `RIQ-2026-000001` (or an MB-204 case with `demo-data/` fixtures), run Phase 2 investigation, then open `/root-cause/:caseId` and click **Generate RCA**.
  3. Upload contradicting evidence, re-run RCA, and verify v1 and v2 are both preserved in Historical RCA Versions.
