# ResolveIQ — Pilot Onboarding Checklist

> **Gate Rule:** The pilot **must not begin** until security, data-handling consent, and RBAC access controls are verified.

## 1. Organization & Contacts
- [ ] Organization name, plant location, and industry segment recorded.
- [ ] Customer Sponsor named (email + phone).
- [ ] Daily Operator (SQE/QE) and Quality Reviewer (QM) named.
- [ ] Support contact & escalation channel shared.

## 2. Data Handling & Security Gate (Mandatory Before Account Creation)
- [ ] Written pilot consent (`PILOT_DATA_PROTECTION.md`) signed/confirmed by Customer Sponsor.
- [ ] Pilot mode selected: `[ ] Sanitized / Anonymized Data` or `[ ] Controlled Live Data (Gemini API terms verified)`.
- [ ] Pilot environment health verified (`/api/health/ready` returns `200`, HTTPS active, CSRF/cookies verified).
- [ ] User accounts provisioned with least-privilege RBAC roles (`quality_manager`, `production_manager`, `inspection_engineer`).

## 3. Process & Format Alignment
- [ ] Current complaint intake channel & typical evidence formats confirmed (`.pdf` text-based, `.csv`; scanned image-only PDFs noted as `requires_manual_review`).
- [ ] Quality terminology mapped (occurrence vs. escape cause, containment, CAPA, 8D D0–D8).
- [ ] Customer's OEM 8D template expectations captured (to identify export/formatting gaps early).
- [ ] Human approval authority & action ownership rules confirmed (who approves RCA, who approves CAPA, who verifies effectiveness).

## 4. Enablement & Success Criteria
- [ ] 30-minute onboarding walkthrough completed with Daily Operator & Quality Reviewer.
- [ ] Baseline metrics captured (`PILOT_SUCCESS_METRICS.md`: current average 8D prep time, investigation time).
- [ ] Weekly 30-minute review calendar invite sent.
