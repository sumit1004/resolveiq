# ResolveIQ — Phase 3C Completion Report
## Corrective & Preventive Action Planner

## 1. Implemented Features

- **Action Planning Eligibility & Guardrails (`actionPlanService.js`):**
  - Blocks planning for closed cases (`409 CASE_NOT_ELIGIBLE_FOR_PLANNING`) and cases without RCA (`409 RCA_REQUIRED_FOR_PLANNING`).
  - Blocks final planning when all candidates are contradicted, human-rejected, or inconclusive (persists an explicit `insufficient_evidence` plan version with `eligible: false`, zero actions, and `missingInformation`).
  - Generates `draft`-only recommendations (`isDraftOnly: true`, every action `status: 'draft'`) when causes are supported/unverified rather than human-verified.
  - Enforces strict `sourceCauseId` ownership and `occurrence` vs `escape` track separation (`400 INVALID_CAUSE_REFERENCE`), plus `evidenceId` referential validation (`400 INVALID_SOURCE_REFERENCE`).
  - Never auto-approves, assigns, completes, or verifies actions, and never executes physical factory actions or external communications.
- **Specialist Agent (`actionPlannerAgent.js`):**
  - Registered as `AGENT_NAMES.ACTION_PLANNER` (`action_planner`) using `promptRegistry.getPrompt('action_planner')` (`v1.0.0`), centralized `geminiProvider` (`gemini-3.5-flash-lite`), `actionPlannerOutputSchema` (Zod), and bounded `<untrusted_document_data>` extraction chunks.

## 2. New & Modified Files

### Created
- `database/migrations/010_action_plans.sql`
- `backend/src/agents/schemas/actionPlanSchemas.js`
- `backend/src/services/actionPlanService.js`
- `backend/src/agents/specialists/actionPlannerAgent.js`
- `backend/tests/action-planner.test.js`
- `docs/phase-3c-completion-report.md`

### Modified
- `backend/src/agents/prompts/promptRegistry.js`
- `backend/src/agents/agentRegistry.js`
- `backend/src/agents/orchestrator.js`
- `backend/src/controllers/caseController.js`
- `backend/src/routes/caseRoutes.js`
- `frontend/src/services/agent.service.js`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/pages/RootCause.jsx`
- `frontend/src/pages/CorrectiveActions.jsx`
- `README.md`

## 3. Database Migration (`010_action_plans.sql`)

Creates 5 normalized InnoDB tables (`utf8mb4_unicode_ci`):
1. `action_plans` — plan header per `(case_id, rca_version_id)` tracking `current_version_number`, `plan_status`, `is_draft_only`, `eligibility_json`, and `generation_summary`.
2. `action_plan_versions` — immutable version snapshots (`UNIQUE (action_plan_id, version_number)`).
3. `corrective_actions` — normalized actions with `source_cause_id` FK -> `rca_cause_candidates(id)`, `cause_track` (`occurrence` | `escape`), `action_type` (`correction` | `containment` | `corrective` | `preventive` | `escape_prevention`), `status` (10 lifecycle states, always `'draft'` from AI), `evidence_backed_flag`, `completion_criteria`, `required_evidence`, and `suggested_duration_days`.
4. `action_evidence` — normalized evidence links (`evidence_id` FK -> `evidence_files(id)`).
5. `action_verifications` — per-action verification method, required record, acceptance criteria, sample/period, owner role, failure condition, and escalation recommendation.

## 4. API Endpoints

- `POST /api/cases/:id/action-plans/generate` (`requireCsrf`, `PERMISSIONS.ACTIONS_CREATE`) — Generates and persists a new immutable `draft` (or `insufficient_evidence`) action plan version.
- `GET /api/cases/:id/action-plans` (`PERMISSIONS.ACTIONS_VIEW`) — Lists case action plans with latest version details.
- `GET /api/cases/:id/action-plans/:planId` (`PERMISSIONS.ACTIONS_VIEW`) — Retrieves full plan details and version list.
- `GET /api/cases/:id/action-plans/:planId/versions` (`PERMISSIONS.ACTIONS_VIEW`) — Lists immutable historical plan versions.
- `GET /api/cases/:id/action-plans/:planId/versions/:version` (`PERMISSIONS.ACTIONS_VIEW`) — Retrieves a specific historical plan version.

## 5. UI Changes (`CorrectiveActions.jsx`)

- Added `/actions/:caseId` route and case/RCA version selectors.
- Displays Occurrence & Escape cause status badges, prominent **DRAFT RECOMMENDATIONS ONLY** banner, Containment/Correction, Corrective, Preventive, and Escape-Prevention action cards, evidence references, completion criteria, verification plans, missing information, and clickable Plan Version History.

## 6. Verification & Security Checks

- **Backend Tests (`npm test`):** **34/34 passed** across 12 suites (`fail 0`, mocked Gemini).
- **Live MySQL (`8.0.46`, `resolveiq`):** **29 tables**, **78 foreign keys**, all 10 migrations (`001`–`010`) applied, `ROLLBACK_VERIFIED: true`.
- **Frontend Production Build (`npm run build`):** Passed (`2284 modules transformed`, `18.82 kB` CSS, `310.46 kB` JS, `built in 3.00s`).
- **Security:** Backend-only `GEMINI_API_KEY`, CSRF + RBAC + case isolation on all endpoints, Zod validation, allowlisted tools, `<untrusted_document_data>` isolation, and backend referential checks on all `sourceCauseId` and `evidenceId` values.

## 7. Known Limitations & Manual Verification

- Automated tests mock Gemini; live Gemini execution (`tests/gemini.live.test.js`) requires running outside a network-restricted sandbox.
- Human approval workflow, task assignment/execution tracking, and final 8D closure belong to Phase 3D+ and are intentionally excluded from Phase 3C.
- **Manual Verification:** Start backend & frontend, sign in as `quality@resolveiq.demo`, complete Investigation & RCA for an MB-204 case, open `/actions/:caseId`, click **Generate Draft Plan**, then click **Regenerate Draft Plan** and inspect Plan Version History (`v1` and `v2`).
