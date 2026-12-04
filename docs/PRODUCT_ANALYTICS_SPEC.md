# ResolveIQ — Privacy-Conscious Product Analytics Specification

## 1. Design Principles
- **Zero Sensitive Data:** Never log or transmit uploaded document contents, complaint descriptions, part drawings, passwords, session tokens, or API keys.
- **No Unnecessary Third-Party Vendors:** Reuse ResolveIQ's existing `case_activities`, `agent_runs`, and structured request logs (`requestLogger.js`) rather than adding external SaaS analytics trackers.
- **Configurable & Scoped:** Analytics emission is controlled by environment configuration (`LOG_LEVEL` / optional analytics flag) and scoped to `caseId`, `actorUserId`, and (when multi-tenancy is introduced) `organizationId`.

---

## 2. Core Workflow Event Taxonomy

| Event Name | Trigger Point | Existing Source Table / Log | Safe Metadata Recorded |
|---|---|---|---|
| `user_logged_in` | Successful `POST /api/auth/login` | `sessions` + structured log | `userId`, `role`, `timestamp` |
| `case_created` | `POST /api/cases` | `cases`, `case_activities` | `caseId`, `severity`, `userId` |
| `evidence_uploaded` | `POST /api/cases/:id/evidence` | `evidence_files`, `case_activities` | `caseId`, `documentType`, `fileExtension`, `fileSize` |
| `triage_completed` | `POST /api/cases/:id/triage` | `agent_runs`, `case_triage_results` | `caseId`, `modelName`, `latencyMs`, `tokenUsage` |
| `investigation_completed` | `POST /api/cases/:id/investigate` | `agent_runs`, `investigation_versions` | `caseId`, `findingsCount`, `latencyMs`, `tokenUsage` |
| `rca_generated` | `POST /api/cases/:id/rca` | `agent_runs`, `rca_versions` | `caseId`, `analysisStatus`, `latencyMs`, `tokenUsage` |
| `rca_reviewed` | `POST /api/cases/:id/rca/review` | `rca_human_reviews` | `caseId`, `humanStatus`, `reviewerId` |
| `action_plan_generated` | `POST /api/cases/:id/action-plans/generate` | `agent_runs`, `action_plans` | `caseId`, `actionsCount`, `latencyMs`, `tokenUsage` |
| `approval_submitted` | `POST /api/cases/:id/action-plans/:planId/submit` | `action_plans`, `case_activities` | `caseId`, `planId`, `actorUserId` |
| `approval_completed` | `POST /api/cases/:id/action-plans/:planId/review` | `action_approval_reviews` | `caseId`, `planId`, `decision`, `reviewerId` |
| `action_started` | `POST /api/actions/:actionId/start` | `corrective_actions`, `case_activities` | `caseId`, `actionId`, `ownerId` |
| `completion_evidence_submitted` | `POST /api/actions/:actionId/evidence` | `action_completion_evidence` | `caseId`, `actionId`, `evidenceType` |
| `verification_completed` | `POST /api/actions/:actionId/verify` | `action_verifications` | `caseId`, `actionId`, `verificationResult` |
| `report_prepared` | `GET /api/cases/:id/8d-report` / `POST .../8d-report` | `eight_d_reports`, `case_activities` | `caseId`, `completenessStatus` |
| `case_closed` | `POST /api/cases/:id/close` | `cases`, `case_activities` | `caseId`, `closedBy`, `durationDays` |
