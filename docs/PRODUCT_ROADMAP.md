# ResolveIQ — Product Roadmap

## 1. Must Fix Before Paid Pilot
- Execute `STAGING_DEPLOYMENT_RUNBOOK.md` on a dedicated TLS-secured staging host with paid-tier Gemini API terms verified.
- Complete 5–10 customer discovery interviews (`CUSTOMER_DISCOVERY_PLAYBOOK.md`) to validate SME pain and 8D template expectations.

## 2. Required for First Paid Customer
- **Configurable OEM 8D Excel/PDF Export:** Allow mapping ResolveIQ D0–D8 fields into customer-specific OEM 8D templates without altering core database schemas.
- **Pilot-Validated Usability Fixes:** Address workflow blockers uncovered during the 2–4 week Design Partner pilot.

## 3. Required for Repeatable SaaS
- **Multi-Tenant Organization Isolation:** Add `organization_id` scoping across cases, evidence, users, analytics, and `STORAGE_PATH`.
- **Shared Object Storage (S3/GCS) & Redis:** Enable horizontal backend scaling and shared rate-limit/session state.
- **Scanned PDF OCR:** Add opt-in OCR for image-only shop-floor inspection sheets currently flagged `requires_manual_review`.
- **Optional Email / Reminder Notifications:** Due-date approaching and pending-approval email digests (explicitly opt-in).

## 4. Later Differentiators
- Cross-case repeat-defect pattern analytics within an organization's own historical 8D library.
- Supplier portal lightweight link for external supplier containment/evidence submission.

## 5. Explicitly Out of Scope
- Unnecessary extra AI agents beyond the core Triage, Investigation, RCA, Validation, and CAPA specialists.
- Autonomous physical manufacturing actions (machine/PLC control or automatic ERP holds).
- Complex custom SAP/Oracle ERP integrations before proven paying customer demand.
- Premature native mobile apps or microservice decomposition.
- Features without an identifiable paying user.
