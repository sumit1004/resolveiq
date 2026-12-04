# ResolveIQ — Phase 3B Completion Report
## Root Cause Validation & Confidence Calibration

## 1. Files Created & Modified

### Created
- `database/migrations/009_rca_validation.sql`
- `backend/src/agents/schemas/rcaValidationSchemas.js`
- `backend/src/services/rcaValidationService.js`
- `backend/src/agents/specialists/rcaValidationAgent.js`
- `backend/tests/rca-validation.test.js`
- `docs/phase-3b-completion-report.md`

### Modified
- `backend/src/agents/prompts/promptRegistry.js` (added `root_cause_validation` prompt `v1.0.0`)
- `backend/src/agents/agentRegistry.js` (registered `AGENT_NAMES.ROOT_CAUSE_VALIDATOR` = `root_cause_validator`)
- `backend/src/agents/orchestrator.js` (dispatches `root_cause_validator` runs to `runRcaValidationAgent`)
- `backend/src/validators/caseValidators.js` (added `rcaCauseReviewParamSchema`)
- `backend/src/controllers/caseController.js` (added `validateCaseRcaVersion`, `getCaseRcaValidation`, `getCaseRcaValidationHistory`, `reviewCaseRcaCause`)
- `backend/src/routes/caseRoutes.js` (added validation and human review endpoints)
- `frontend/src/services/agent.service.js` (added validation and human review API helpers)
- `frontend/src/pages/RootCause.jsx` (added AI validation summary, calibrated confidence & counts, Occurrence vs Escape validation panels, Quality Manager review controls with mandatory justification, and validation history)
- `README.md` (updated documentation links and MB-204 demo steps)

## 2. Database Schema Changes (`009_rca_validation.sql`)

Creates 3 normalized InnoDB tables (`utf8mb4_unicode_ci`) while preserving `rca_versions` and `rca_cause_candidates` immutably:
1. `rca_validation_versions` — immutable validation run snapshots per RCA version (`UNIQUE (rca_version_id, validation_version_number)`).
2. `rca_candidate_validations` — per-candidate validation status (`unverified`, `supported`, `weakened`, `inconclusive`, `contradicted`, `human_verified`, `human_rejected`), qualitative confidence (`low`, `medium`, `high`), `confidence_reasoning`, evidence counts, `major_uncertainty`, `evidence_coverage`, `evaluation_dimensions_json`, supporting/contradicting evidence references, `missing_evidence_json`, and `required_investigation_json`.
3. `rca_human_reviews` — append-only audit log of Quality Manager decisions (`human_verified` / `human_rejected`), mandatory `justification`, `reviewed_by`, and `reviewed_at`.

## 3. Agent Architecture & Validation Logic

- `runRcaValidationAgent` loads the target RCA version, case details, evidence files, bounded extracted chunks (`<untrusted_document_data>`), and Phase 2 investigation findings.
- Calls centralized `geminiProvider` (`gemini-3.5-flash-lite`) via `executeWithStructuredRetry` with `rcaValidationOutputSchema`.
- `AI_VALIDATION_STATUSES` strictly forbids AI from assigning `human_verified` or `human_rejected`.
- `calibrateCandidateAssessment()` deterministically enforces:
  - Evidence counts match actual validated references.
  - Zero supporting & contradicting evidence cannot be `supported` or `medium`/`high` confidence (forced to `inconclusive` / `low`).
  - Contradicting evidence reduces `high` confidence to `medium`.
- `rcaValidationService` verifies all cited `evidenceId`s belong to the case (`400 INVALID_SOURCE_REFERENCE`) and all `candidateId`s belong to the target RCA version and track (`400 INVALID_CANDIDATE_REFERENCE`).

## 4. API Contracts & Human Review Flow

- `POST /api/cases/:id/rca/:version/validate` (`requireCsrf`, `PERMISSIONS.INVESTIGATION_RUN`) — Runs `root_cause_validator` and persists a new validation version.
- `GET /api/cases/:id/rca/:version/validation` (`PERMISSIONS.RCA_VIEW`) — Returns `{ rcaVersionId, rcaVersionNumber, latestValidation, validationVersions, humanReviews }`.
- `GET /api/cases/:id/rca/:version/validation/history` (`PERMISSIONS.RCA_VIEW`) — Returns `{ rcaVersionId, rcaVersionNumber, versions, humanReviews }`.
- `POST /api/cases/:id/rca/:version/causes/:causeId/review` (`requireCsrf`, `PERMISSIONS.RCA_REVIEW`, `humanReviewInputSchema`) — Quality Manager only; requires `decision` (`human_verified` | `human_rejected`) and `justification` (10–2000 chars); appends an immutable record to `rca_human_reviews` and logs case activity.

## 5. Verification Results

- **Backend Test Suite (`npm test`):** **33/33 passed** across 11 suites (`fail 0`, mocked Gemini).
- **Live MySQL (`8.0.46`, `resolveiq`):** **24 tables**, **58 foreign keys**, all 9 migrations (`001`–`009`) applied, `ROLLBACK_VERIFIED: true`.
- **Frontend Production Build (`npm run build`):** Passed (`2284 modules transformed`, `18.82 kB` CSS, `297.84 kB` JS, `built in 17.49s`).

## 6. Known Limitations

- Automated backend tests use mocked Gemini responses; live Gemini execution (`tests/gemini.live.test.js`) requires running outside a network-restricted sandbox.
- Corrective-action planning and task execution belong to Phase 3C and are intentionally excluded from Phase 3B.
