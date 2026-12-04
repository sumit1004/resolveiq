# ResolveIQ — Pilot Success Metrics

> **Honesty Rule:** Baseline and pilot values are **not populated** until measured with a real pilot organization. Do not fabricate baseline or outcome numbers.

## Baseline vs. ResolveIQ-Assisted Measurement Framework

| Metric | Definition | Measurement Methodology | Data Source |
|---|---|---|---|
| **8D Report Preparation Time** | Hours from complaint intake to completed D0–D8 draft | Baseline: QM/SQE self-reported average on last 3–5 historical cases. Pilot: `cases.created_at` to `eight_d_reports.updated_at` minus waiting time + operator time log. | Discovery interview + `cases`, `eight_d_reports`, Weekly Review log |
| **Initial Investigation Time** | Hours from evidence upload to completed triage + investigation | Baseline: time to collate files and summarize findings. Pilot: `evidence_files.created_at` to `investigation_versions.created_at`. | Discovery interview + `evidence_files`, `investigation_versions` |
| **Evidence Completeness** | % of required case evidence types present before RCA | Count of extracted files (`processed`) vs. identified missing evidence items in investigation output. | `evidence_files`, `investigation_versions` |
| **Root Cause Review Acceptance** | % of AI-generated cause candidates accepted (`verified`) vs. rejected by QM | `COUNT(human_status = 'verified') / COUNT(total candidates reviewed)` | `rca_human_reviews`, `rca_cause_candidates` |
| **CAPA Plan Acceptance** | % of AI-drafted CAPA plans approved without full rewrite | `COUNT(decision = 'approved') / COUNT(submitted reviews)` | `action_approval_reviews` |
| **Human Approval Time** | Hours from CAPA plan submission to QM/Admin approval | `action_approval_reviews.reviewed_at - action_plans.submitted_at` | `action_plans`, `action_approval_reviews` |
| **Action Completion Rate** | % of approved actions marked completed on or before target due date | `COUNT(completed_at <= due_date) / COUNT(approved actions)` | `corrective_actions` |
| **Verification Completion Rate** | % of completed actions with recorded human effectiveness verification | `COUNT(verification_status = 'passed') / COUNT(completed actions)` | `action_verifications`, `corrective_actions` |
| **Rework Rate** | % of cases/plans requiring re-investigation or rejected verification | Count of stale plan flags, `request_changes`, or `failed` verifications per case. | `action_approval_reviews`, `action_verifications`, `case_activities` |
| **User Adoption & Weekly Active Users (WAU)** | Distinct authorized users performing >= 1 workflow action per week | Distinct `actor_user_id` count per week across pilot organization. | `case_activities`, `sessions` |
| **AI Cost per Completed Case** | Estimated USD Gemini token spend per closed case | Sum of estimated token costs across `agent_runs` for that `case_id` (`src/config/pricing.js`). | `agent_runs` (estimated, not live billing) |
| **Willingness to Continue Paying** | Sponsor decision to convert to paid subscription at Week 4 | Recorded Sponsor response in Stage 10 Commercial Discussion. | Stage 10 Commercial Review notes |
