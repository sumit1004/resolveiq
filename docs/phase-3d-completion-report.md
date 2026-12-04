# ResolveIQ — Phase 3D Completion Report
## Human Approval & Governance System

## 1. Approval Architecture & Role/Permission Mapping

- **Governance Principle:** AI generates `draft` recommendations only; only authorized humans (`PERMISSIONS.ACTIONS_APPROVE`) can approve, reject, or request changes.
- **Role Mapping (`permissions.js`):**
  - `quality_manager`: `actions.create` (submit plans for approval) + `actions.approve` (review/approve/reject/request changes).
  - `admin`: `actions.approve` (system-level governance).
  - `production_manager` & `inspection_engineer`: `actions.view` (no approval authority; backend returns `403 FORBIDDEN`).
- **Self-Approval Policy:** Plan creators cannot approve their own action plans or actions (`403 SELF_APPROVAL_PROHIBITED`), though they may reject or request changes.
- **Reviewer Identity Integrity:** `reviewer_user_id` is always derived from the server-side authenticated session (`req.user.id`), never from request payloads.

## 2. Database Changes (`011_action_approval_governance.sql`)

- Extended `action_plans.plan_status` and `action_plan_versions.plan_status` ENUMs with `partially_approved` and `changes_requested`, plus `submitted_by`, `submitted_at`, and `change_summary`.
- Extended `corrective_actions.status` ENUM with `changes_requested`.
- Created `action_approval_reviews` (append-only immutable audit table recording `entity_type`, `entity_id`, `case_id`, `action_plan_id`, `plan_version_number`, `reviewer_user_id`, `decision`, `justification`, `previous_status`, `new_status`, and `created_at`).

## 3. Versioning & Stale RCA Rules

- `draft` -> `pending_approval` -> `approved` / `partially_approved` / `rejected` / `changes_requested`.
- Requesting changes (`changes_requested`) preserves the reviewed version immutably and creates a new editable `draft` revision (`version_number + 1`) copying actions, evidence links, and verification specs with `change_summary`.
- Outdated plan versions cannot be reviewed (`409 OUTDATED_PLAN_VERSION`).
- Already-approved/rejected actions cannot be re-reviewed (`409 INVALID_APPROVAL_STATE`).
- Closed cases cannot be submitted or reviewed (`409 CASE_CLOSED`).
- Plans referencing a superseded RCA version are flagged `isRcaOutdated: true` in API responses and UI banners.

## 4. API Contracts

- `POST /api/cases/:id/action-plans/:planId/submit-for-approval` (`requireCsrf`, `PERMISSIONS.ACTIONS_CREATE`)
- `POST /api/cases/:id/action-plans/:planId/review` (`requireCsrf`, `PERMISSIONS.ACTIONS_APPROVE`, `actionReviewBodySchema`)
- `POST /api/cases/:id/actions/:actionId/review` (`requireCsrf`, `PERMISSIONS.ACTIONS_APPROVE`, `actionReviewBodySchema`)
- `GET /api/cases/:id/action-plans/:planId/approval-history` (`PERMISSIONS.ACTIONS_VIEW`)
- `GET /api/cases/:id/pending-approvals` (`PERMISSIONS.ACTIONS_VIEW`)

## 5. UI Implementation

- **`CorrectiveActions.jsx`:** Added **Submit for Approval**, **Outdated RCA Warning** banner, Plan-Level & Action-Level governance review controls (mandatory justification >= 10 chars + explicit confirmation before Approve/Reject), and **Approval History Timeline**.
- **`Approvals.jsx`:** Wired `/approvals` Approval Center to live `listCasePendingApprovalsRequest` across accessible cases.

## 6. Verification Results

- **Backend Tests (`npm test`):** **35/35 passed** across 13 suites (`fail 0`, including `tests/human-approval.test.js`).
- **Live MySQL (`8.0.46`, `resolveiq`):** **30 tables**, **82 foreign keys**, all 11 migrations (`001`–`011`) applied, `ROLLBACK_VERIFIED: true`.
- **Frontend Production Build (`npm run build`):** Passed (`vite build`).

## 7. Known Limitations & Manual Verification

- In-app notifications use case activity audit logs (`case_activities`) and UI toasts; external email/SMS notifications and action execution/8D closure belong to later phases.
- **Manual Verification:** Create & submit a draft plan as `quality@resolveiq.demo`, sign in as `admin@resolveiq.demo`, open `/approvals` -> **Open Review**, test **Request Changes** (creates v2 draft), resubmit v2, then approve individual actions to observe `partially_approved` -> `approved` and the Approval History Timeline.
