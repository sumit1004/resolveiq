# ResolveIQ — Phase 4D Tenant Architecture Audit

## 1. Current Ownership & Role Model (Pre-4D)
- **User Ownership:** `users` (`001_initial_schema.sql`) has global `email` and single `role` (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`) with no organization binding.
- **Case Ownership:** `cases` (`003_cases_evidence_activity.sql`) has `created_by` and `assigned_to`, with no `organization_id`.
- **Authorization Assumption:** `canUserAccessCase(user, caseRecord)` in `backend/src/services/caseService.js` grants `admin` and `quality_manager` unrestricted access to **every** case in the database. `dashboardService.js` and `activityService.js` aggregate across all cases when `isPrivileged` is true.

---

## 2. Table Classification

### A. Global / Platform Tables (No `organization_id`)
- `schema_migrations`, `case_sequences` (case numbering sequence), `users` (identity), `sessions` (auth session).

### B. Direct Tenant-Owned Root Tables (Require Explicit `organization_id`)
- `organizations` (tenant root)
- `organization_memberships` (`organization_id`, `user_id`, `role`, `status`)
- `organization_invitations` (`organization_id`, `token_hash`, `role`, `status`)
- `organization_subscriptions` (`organization_id`, `plan_tier`, `status`)
- `organization_usage_meters` & `usage_events` (`organization_id`, `period_ym`)
- `billing_events` (`organization_id`, `provider_event_id`)
- `cases` (`organization_id` FK -> `organizations.id`)

### C. Child Tables Inheriting Ownership via `cases.id` (`case_id`)
- `evidence_files`, `evidence_extractions`, `evidence_extraction_chunks`, `evidence_requests`, `case_activities`, `agent_runs`, `agent_logs`, `case_triage_results`, `investigation_versions`, `evidence_findings`, `finding_sources`, `rca_versions`, `rca_five_whys`, `rca_fishbone_causes`, `rca_cause_candidates`, `rca_evidence_references`, `rca_validation_versions`, `rca_candidate_validations`, `rca_human_reviews`, `action_plans`, `action_plan_versions`, `corrective_actions`, `action_approval_reviews`, `action_assignment_history`, `action_progress_updates`, `action_completion_evidence`, `action_verifications`, `eight_d_reports`.
- **Invariant:** Every query on these child tables MUST join or validate against `cases.organization_id` matching the authenticated user's verified `req.tenant.organizationId`.

---

## 3. Cross-Organization Access Risks & Migration Strategy
- **Risks Identified:**
  1. `GET /api/cases`, `GET /api/cases/:id`, `GET /api/dashboard/summary`, `GET /api/evidence`, and `GET /api/evidence/:id/download` would leak cross-tenant data unless scoped by `organization_id`.
  2. Client-supplied `organization_id` in headers/body must never be trusted without verifying an `active` row in `organization_memberships` and `organizations.status === 'active'`.
- **Migration Strategy (`013_multi_tenant_organizations_billing.sql`):**
  1. Create `organizations`, `organization_memberships`, `organization_invitations`, `organization_subscriptions`, `organization_usage_meters`, `usage_events`, and `billing_events`.
  2. Insert a default legacy organization (`00000000-0000-4000-8000-000000000001`) so all existing users and cases are preserved without null ownership.
  3. Add nullable `organization_id` to `cases`, backfill all existing cases to the legacy organization, then alter `cases.organization_id` to `NOT NULL` with FK `fk_cases_organization` and index `idx_cases_org_created`.
  4. Map all existing `users` into `organization_memberships` for the legacy organization.
