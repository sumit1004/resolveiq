# ResolveIQ — Role-Based Workflow Manual

> **System Principle:** ResolveIQ has **four canonical human login roles** (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`). The AI agent is an **orchestrated backend system**, never a login role, and cannot self-approve or close cases.

---

## 1. Role Guides

### A. `admin` (`admin@resolveiq.demo`)
- **Purpose:** Workspace, user, organization, billing, and independent governance oversight.
- **Login Responsibilities:** Manage user accounts, organization settings/invitations, monitor system health, and act as an independent approver for CAPA plans drafted by the Quality Manager.
- **Sidebar Sections:** Overview (`/dashboard`), Complaints, Evidence, Investigations, Root Cause, Corrective Actions, Approvals, Reports, Agent Activity, Organization, Billing & Usage, Users, Settings.
- **Allowed Actions:** User CRUD, case create/view/update/assign, evidence upload/view, CAPA plan approval (`actions.approve`), 8D report approval (`reports.approve`), case closure (`cases.close`).
- **Restricted Actions:** Cannot run AI investigations (`investigation.run`), cannot review/verify RCA causes (`rca.review`), cannot create/assign CAPAs (`actions.create`, `actions.assign`), cannot verify action effectiveness (`actions.verify`), cannot generate 8D reports (`reports.generate`).
- **Next Handoff:** After Admin approves a CAPA plan, `quality_manager` assigns actions to owners (`production_manager` / `inspection_engineer`).

### B. `quality_manager` (`quality@resolveiq.demo`)
- **Purpose:** End-to-end supplier quality recovery lead.
- **Login Responsibilities:** Intake complaints, assign cases, run AI Triage/Investigation/RCA/CAPA, validate & human-verify RCA causes, assign actions, verify effectiveness, prepare 8D reports, and close cases.
- **Sidebar Sections:** Same as Admin except **Users** (`/users` is hidden; lacks `users.view`).
- **Allowed Actions:** Full case/evidence/investigation/RCA/CAPA/8D/closure workflow (`cases.*`, `evidence.*`, `investigation.run`, `rca.*`, `actions.*`, `reports.*`, `cases.close`).
- **Restricted Actions:** Cannot manage workspace users (`users.*`), and **cannot self-approve** an action plan they drafted (`403 SELF_APPROVAL_PROHIBITED`).
- **Next Handoff:** Submits CAPA plan to `admin` (or a second `quality_manager`) for approval; assigns approved actions to `production_manager`.

### C. `production_manager` (`production@resolveiq.demo`)
- **Purpose:** Shop-floor corrective action owner and execution lead.
- **Login Responsibilities:** Execute assigned corrective/containment/preventive actions, log progress updates, and submit actions for effectiveness verification.
- **Sidebar Sections:** Overview (`/dashboard`), Complaints, Evidence, Investigations, Root Cause, Corrective Actions, Reports, Agent Activity, Settings (Approvals and Users hidden).
- **Allowed Actions:** View assigned/created cases (`cases.view`), view evidence (`evidence.view`), view RCA (`rca.view`), view/execute assigned actions (`actions.view`, `start`, `progress`, `submit-verification`), verify actions (`actions.verify`).
- **Restricted Actions:** Cannot create/assign cases, cannot upload evidence (`evidence.upload` -> `403`), cannot run AI workflows, cannot review RCA, cannot approve CAPA plans, cannot close cases.
- **Next Handoff:** Submits completed action for verification → `quality_manager` or `inspection_engineer` verifies effectiveness.

### D. `inspection_engineer` (`inspection@resolveiq.demo`)
- **Purpose:** Metrology, dimensional inspection, evidence upload, and effectiveness verification.
- **Login Responsibilities:** Upload inspection logs/certificates (`inspection.csv`, calibration PDFs), upload completion proof, and verify corrective action effectiveness (`passed` / `failed` / `inconclusive`).
- **Sidebar Sections:** Overview (`/dashboard`), Complaints, Evidence, Investigations, Root Cause, Corrective Actions, Reports, Agent Activity, Settings.
- **Allowed Actions:** View assigned/created cases, upload & view evidence (`evidence.upload`, `evidence.view`), view RCA & actions, verify actions (`actions.verify`).
- **Restricted Actions:** Cannot create/assign cases, cannot run AI workflows, cannot review RCA, cannot approve CAPAs, cannot close cases.
- **Next Handoff:** After uploading inspection evidence, `quality_manager` runs AI investigation/RCA; after verifying completed actions (`passed`), `quality_manager` prepares 8D and closes the case.

---

## 2. Complete MB-204 Walkthrough (Synthetic Case)

1. **Intake (`quality_manager`):** Creates `MB-204` (`Batch B-204`, `10.00mm ±0.10mm`, `10.24mm` observed, `120` rejected). Assigns case to `inspection_engineer`.
2. **Evidence (`inspection_engineer` + `quality_manager`):** `inspection_engineer` uploads `inspection.csv`; `quality_manager` uploads `complaint.pdf`.
3. **AI Orchestration (`quality_manager`):** Runs `run-workflow` (Intake & Triage + Evidence Investigation) → findings cite `inspection.csv` (`10.24mm > 10.10mm`).
4. **RCA & Human Review (`quality_manager`):** Generates 5-Why + 6M Fishbone RCA, validates v1, and marks Occurrence & Escape causes `human_verified` with justification.
5. **CAPA & Approval (`quality_manager` → `admin`):** `quality_manager` generates draft CAPA and submits for approval (self-approval is blocked with `403 SELF_APPROVAL_PROHIBITED`). `admin` approves the plan.
6. **Execution (`quality_manager` → `production_manager`):** `quality_manager` hands off case assignment and assigns actions to `production_manager`. `production_manager` starts work, logs 100% progress, and submits for verification (`quality_manager` uploads completion evidence).
7. **Verification & Closure (`quality_manager`):** Verifies each action (`passed`), prepares D0–D8 report, and closes `MB-204` (`status: closed`).
