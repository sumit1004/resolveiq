# ResolveIQ V2 — Simplified Product Workflow

## Core Principle

> "Users should not manage software workflows. ResolveIQ should manage complaint workflows and ask users only for actions that require human involvement."

ResolveIQ V2 preserves the full underlying quality engineering engine (intake, evidence extraction, AI investigation, 5-Why / 6M RCA, CAPA planning, human approvals, action execution/verification, D0–D8 reporting, RBAC, and multi-tenant isolation) while simplifying the user-facing experience into three core work surfaces and one unified case workspace.

---

## Navigation & Work Surfaces

| Surface | Route | Purpose |
| --- | --- | --- |
| **Inbox** | `/inbox` | Actionable notifications and agent-attention alerts (`/api/notifications`) |
| **My Work** | `/my-work` | Role-specific human task queue (`/api/my-work`) — default post-login landing page |
| **All Cases** | `/cases` | Organization-wide case list, filtering, and internal complaint intake |
| **Case Workspace** | `/cases/:id` | Single unified 6-tab workspace (`Summary`, `Evidence`, `Investigation & RCA`, `Actions & Approvals`, `8D Report`, `Activity`) |
| **Settings & Admin** | `/admin/*`, `/billing` | Compact secondary section for organization, users, and billing |

---

## End-to-End Autonomous Flow

1. **Complaint Intake (External or Internal)**
   - **External customer** submits via `/portal/:orgSlug` (`POST /api/portal/:orgSlug/complaints`) and receives a tracking link `/portal/status/:token`.
   - **Internal user** (or internal intake form) submits via `POST /api/cases/intake`, with duplicate-detection on active cases sharing `part_number` and `batch_number` (plus `complaint_reference` when provided).
2. **Autonomous Triage & Investigation**
   - `intakeService.submitUnifiedComplaint` triggers `orchestrator.runFullWorkflow` asynchronously.
   - The AI orchestrator runs triage, evidence synthesis, root cause analysis (5-Why / 6M), and draft CAPA generation without waiting for manual screen-to-screen clicks.
3. **Human Notification & Role Queues**
   - When the orchestrator finishes or encounters an uncertainty/needs-attention condition, `orchestrator.js` emits idempotent in-app notifications (`investigation_ready` or `agent_attention_required`) into the `notifications` table.
   - `GET /api/my-work` surfaces the exact items requiring each user's human action.
4. **Human Decisions in Unified Case Workspace**
   - **Quality Manager**: Reviews AI investigation/RCA/CAPA drafts, approves/rejects/requests changes, verifies completed actions, approves D8 closure.
   - **Production Manager**: Executes assigned corrective/preventive actions and submits completion evidence.
   - **Inspection Engineer**: Uploads inspection evidence, verifies evidence quality, and performs containment/verification tasks.
   - **Admin**: Manages organization users, roles, and billing; retains full operational oversight.
5. **External Sanitized Status**
   - Customers visiting `/portal/status/:token` see sanitized milestone progress (without internal RCA debates, internal user IDs, or sensitive notes).
