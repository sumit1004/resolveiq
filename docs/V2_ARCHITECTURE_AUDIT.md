# ResolveIQ V2 — Architecture Audit & Implementation Plan

## 1. Implemented Functionality (Verified in Codebase)
- **Backend Core:** Express 4 modular monolith with cookie auth (`HttpOnly`), CSRF (`X-CSRF-Token`), 4-role RBAC (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`), multi-tenant `organizations` + `organization_memberships` (`013`), rate limiters, and structured logging.
- **AI & Quality Lifecycle:** `@google/genai` (`gemini-3.5-flash-lite`) via `geminiProvider.js`, deterministic `.pdf`/`.csv` extraction, Intake & Triage, Evidence Investigation, 5-Why & 6M Fishbone RCA, RCA Validation & Human Review, CAPA Planner, Human Approval (with self-approval ban), Action Execution & Verification, and D0–D8 Closure Gates.

## 2. Partially Implemented / Gaps Identified
1. **Single-Assignee Case Access (`cases.assigned_to`):** `canUserAccessCase` only checks `assigned_to` or `created_by` for non-privileged roles. Multiple participants (e.g., `inspection_engineer` + `production_manager` both working on the same case) cannot simultaneously access it without reassigning `assigned_to`.
2. **Completion Evidence Permission:** `caseRoutes.js` line 302 enforces `PERMISSIONS.EVIDENCE_UPLOAD` on `POST /:id/actions/:actionId/completion-evidence`, blocking `production_manager` from uploading completion proof for their own assigned action.
3. **Fragmented Navigation:** Sidebar currently lists 13 destinations across Operations, Governance & AI, and Administration, forcing users to jump between `Complaints`, `Evidence`, `Investigations`, `Root Cause`, `Corrective Actions`, `Approvals`, `Reports`, and `Agent Activity`.
4. **Customer Complaint Portal:** No public-facing organization-scoped complaint portal or customer status lookup token exists yet.
5. **In-App Notifications & My Work Queue:** No persisted `notifications` table or dedicated `Inbox` / `My Work` actionable work queue exists yet.

## 3. Security Risks & Guardrails
- Public customer portal must resolve `organization_id` exclusively from verified `organizations.slug` (never trust client-submitted `organization_id`), use high-entropy SHA-256 hashed status tokens with expiry, apply rate limiting + upload validation, and never expose internal AI findings, employee names, or approval discussions externally.
- Autonomous agent coordination must reuse existing `orchestrator`, `triageService`, `investigationService`, and `evidence_requests`, using idempotency keys for notifications so retries never duplicate tasks or notifications.
