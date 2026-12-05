# ResolveIQ V2 — Agent Autonomy & Governance

## Core Philosophy

ResolveIQ V2 automates complaint orchestration (`backend/src/agents/orchestrator.js`) while keeping all binding quality decisions under human governance.

---

## What the Autonomous Agent Does

1. **Automatic Workflow Execution (`runFullWorkflow`)**
   - Triggered upon unified complaint intake (`intakeService.submitUnifiedComplaint`) or manual workflow execution.
   - Coordinates triage, evidence synthesis, root cause analysis (5-Why / 6M), and draft CAPA action planning.
2. **Idempotent In-App Notifications (`backend/src/services/notificationService.js`)**
   - When `runFullWorkflow` completes or requires human review, it emits idempotent notifications into the `notifications` table:
     - `investigation_ready` — AI investigation/drafts are ready for Quality Manager review.
     - `agent_attention_required` — Workflow encountered gaps, low confidence, or items requiring human intervention.
   - Idempotency keys prevent duplicate alert spam on retries or repeated triggers.

---

## What Remains Strictly Human-Governed

- **No Autonomous Certification:** ResolveIQ never certifies a root cause or closes a customer complaint autonomously.
- **Approval Gates:** RCA/CAPA approvals, action effectiveness verification, and D8 closure remain gated behind explicit human RBAC permissions and self-approval checks.
- **Auditability:** All AI agent runs, state transitions, approvals, and action evidence remain logged in the existing audit and agent activity tables and visible in the Case Workspace `Activity` tab.
