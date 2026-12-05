# ResolveIQ V2 — Role Responsibility Guide

## Canonical Roles

ResolveIQ enforces four canonical human roles. The AI agent is an orchestrated system, **not** a login role.

1. **`admin`**
2. **`quality_manager`**
3. **`production_manager`**
4. **`inspection_engineer`**

---

## Role-Specific `My Work` Queues (`/my-work` & `/api/my-work`)

After login (`frontend/src/pages/Login.jsx`), users land on `/my-work` (`frontend/src/pages/MyWork.jsx`), which displays only the work requiring their human decision or action:

| Role | Primary Human Responsibilities | `My Work` Focus |
| --- | --- | --- |
| **Quality Manager (`quality_manager`)** | Triage/review AI investigation, approve/reject RCA & CAPA plans, verify action effectiveness, approve D8 closure | Cases needing triage/review, pending approvals, actions awaiting verification, cases ready for closure |
| **Production Manager (`production_manager`)** | Execute assigned corrective/preventive actions, upload completion evidence, coordinate shop-floor containment | Actions assigned to the user or requiring execution & completion evidence |
| **Inspection Engineer (`inspection_engineer`)** | Upload and verify inspection/lot evidence, record measurement/containment findings | Cases/actions needing inspection evidence or containment verification |
| **Admin (`admin`)** | Organization setup, user/role management, billing, and operational oversight | Organization oversight, unassigned/escalated items, and admin settings |

---

## Multi-Participant Case Access (`case_participants`)

In V2 (Migration `014` + `backend/src/services/caseService.js` + `backend/src/services/actionExecutionService.js`):
- Case visibility is no longer limited to a single `assigned_to` user.
- Assigning an action via `assignAction` upserts the assignee into `case_participants` as `action_owner`.
- `canUserAccessCase` checks `participant_user_ids` from active `case_participants` rows alongside organization/role rules.
- `POST /api/cases/:id/actions/:actionId/completion-evidence` uses `PERMISSIONS.ACTIONS_VIEW` so assigned action owners (including Production Managers) can submit completion evidence on their assigned actions.

---

## Governance & Self-Approval Rules Preserved

- RBAC permission checks remain enforced on every backend route.
- Self-approval restrictions remain intact: users cannot bypass approval gates or approve their own restricted submissions where forbidden by existing approval policy.
