# ResolveIQ — Dashboard & Role UX Audit

## 1. Findings Before Fix
- **Identical Overview for All Roles:** `Dashboard.jsx` previously rendered the same 8 KPIs (`Total Complaints`, `Open Cases`, `Active Investigations`, etc.) regardless of whether the logged-in user was `admin`, `quality_manager`, `production_manager`, or `inspection_engineer`.
- **Hardcoded Placeholder Metric:** `dashboardService.js` previously returned `overdueActions: 0` instead of querying `corrective_actions`.
- **Opaque Agent Activity:** `AgentActivity.jsx` omitted `run_type` (trigger), `retry_count`, `summary_json` findings/missing-evidence summary, and explicit human-review gate status.

## 2. Implemented Improvements
- **Role-Specific Dashboards (`dashboardService.js` + `Dashboard.jsx`):**
  - `admin`: Organization Status, Active Users, Active Cases, Plan Tier, Pending Approvals, System Health.
  - `quality_manager`: New Complaints, Active Investigations, Missing Evidence, Pending Approvals, Awaiting Closure, My Open Tasks.
  - `production_manager`: Assigned Cases, Pending Actions, Overdue Actions (real `due_date < CURDATE()` query), Evidence Requests, Awaiting Verification, My Open Tasks.
  - `inspection_engineer`: Assigned Cases, Inspection Requests, Waiting for Evidence, Evidence Failures, Awaiting Verification, My Open Tasks.
- **Agent Activity Clarity (`AgentActivity.jsx`):** Added `Trigger`, `Retries`, `Governance` columns and a structured Run Summary panel inside the inspection drawer (`Case`, `Trigger`, `Status`, `Last Completed Step`, `Findings Created`, `Evidence Analysed`, `Missing Evidence`, `Human Review`).

## 3. Known Limitations & Unimplemented Workflows (Honest Gaps)
1. **Single-Assignee Case Access (`cases.assigned_to`):** A case only stores one `assigned_to` user ID. If `inspection_engineer` holds `cases.assigned_to` while `production_manager` is assigned a `corrective_action`, `production_manager` receives `403 CASE_ACCESS_DENIED` until `cases.assigned_to` is handed off to `production_manager` (or multi-participant case ACL is added in a future phase).
2. **Completion Evidence Upload Permission:** `production_manager` does not have `evidence.upload` in `permissions.js`, so uploading file-based completion proof on `/completion-evidence` requires `inspection_engineer` or `quality_manager`.
3. **Production Manager / Inspection Engineer Reports Visibility:** Both roles lack `reports.view` in `permissions.js`, though the sidebar previously did not restrict `/reports` links beyond `hasPermission('reports.view')`.
4. **Scanned PDF OCR:** Image-only scanned PDFs remain flagged `requires_manual_review`.
