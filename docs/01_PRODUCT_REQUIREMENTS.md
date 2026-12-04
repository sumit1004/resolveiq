# ResolveIQ — Product Requirements Document (PRD)
**Version:** 1.0 · **Status:** Pre-development baseline · **Product:** ResolveIQ — Autonomous Supplier Quality Recovery System

## 1. Executive summary
ResolveIQ is an evidence-led investigation and corrective-action coordination system for small and medium-sized manufacturing suppliers. When a buyer/OEM raises a quality complaint or SCAR, ResolveIQ extracts the complaint, searches uploaded factory records, identifies missing or contradictory evidence, develops clearly labelled root-cause hypotheses, proposes corrective actions, tracks reviewed tasks and prepares an evidence-linked 8D response.

**It is not merely an 8D writer.** Its product objective is to move a complaint from intake toward a reviewable, evidence-supported resolution while leaving safety-critical and quality-critical decisions with qualified people.

## 2. Problem statement
Supplier quality complaints require coordination across quality, production, inspection, inventory and management. Relevant information is scattered across PDFs, spreadsheets, inspection reports, production logs and email. Manual work is required to identify affected batches, collect records, investigate causes, determine containment, assign actions, track deadlines and prepare 8D/SCAR responses. Fragmented coordination can create late responses, incomplete investigations, repeated follow-ups, weak corrective actions and recurring defects.

## 3. Product outcome and value hypothesis
- Reduce time spent locating and reconciling records.
- Make evidence gaps and contradictions visible earlier.
- Keep every material finding linked to its source.
- Turn reviewed recommendations into trackable tasks.
- Re-evaluate hypotheses when new evidence arrives.
- Produce a reviewable 8D draft with pending items clearly marked.

These are hypotheses to validate in pilots, not proven customer outcomes.

## 4. Initial ICP and users
**Beachhead ICP:** small automotive component suppliers and precision/CNC manufacturers already receiving structured customer complaints, SCARs or 8D requests and maintaining inspection/production records in files.
**Secondary:** electrical/electronics and industrial parts suppliers; quality consultants serving multiple factories.
**Later:** large OEMs and multi-factory enterprises.

| Role | Permissions / responsibilities |
|---|---|
| Factory admin / owner | Workspace, user and factory settings; broad operational visibility |
| Quality manager | Create/review cases, evidence, hypotheses, action plans and reports; approve/reject controlled decisions |
| Production manager | View assigned cases; provide production evidence; update assigned actions |
| Inspection engineer | Provide measurement/inspection evidence; update assigned tasks |
| Reviewer | Review and approve/reject root-cause conclusions, action plans and final reports |
| Agent (system identity) | Run permitted analysis and narrow backend tools; never approve its own critical decisions |

Hackathon simplification: one demo workspace; use a quality-manager account and simulated department participants. Multi-tenant collaboration is post-hackathon.

## 5. Product principles
1. Evidence before conclusions.
2. Fact, inference, hypothesis and missing information are distinct.
3. Every material finding cites a file and page/row/record.
4. Proposed ≠ approved ≠ implemented ≠ verified.
5. AI proposes; authorized humans approve critical decisions.
6. New evidence triggers targeted re-investigation and preserves prior history.
7. One backend monolith; four logical specialist roles coordinated by one orchestrator.
8. No fabricated customer outcomes or synthetic data presented as real.

## 6. MVP scope (hackathon)
### Must ship
- Create a complaint from structured form/text/PDF.
- Extract and validate key complaint fields; show missing fields for correction.
- Persist case and status.
- Upload PDF/CSV evidence linked to a case.
- Parse supported PDF text and CSV rows.
- Match part/batch identifiers and display source references.
- Identify evidence gaps and contradictions.
- Generate evidence-linked, explicitly unverified root-cause hypotheses (5-Why/Fishbone structure).
- Propose containment/corrective/preventive actions.
- Store proposed tasks; allow human approve/reject.
- Upload new evidence and run targeted re-investigation; preserve old hypothesis versions.
- Generate D0–D8 report draft with source references, unresolved items and approval state.
- Real backend tool execution log visible in activity timeline.
- Seeded MB-204 demo case and test files.

### Simplified
- Demo login or single seeded user.
- Single workspace.
- One supported complaint PDF layout and known CSV headers.
- Local disk file storage.
- Polling for run status.
- Basic PDF export or printable HTML.
- Agent activity panel embedded in case workspace.

### Explicitly out of scope
- Full ERP, MES, PLM or enterprise QMS.
- Autonomous machine shutdown, stock quarantine, shipment hold or physical controls.
- Automatic external email sending.
- Unrestricted SQL, shell or arbitrary network tools for the model.
- Four separately deployed agents/microservices.
- General-purpose chatbot.
- Claims of scientifically verified root cause without evidence and human review.
- Production-grade multi-tenant billing, analytics and integrations in hackathon build.

## 7. Core user journeys
### Journey A — Complaint to investigation
1. Quality manager opens New Complaint.
2. Enters/pastes complaint or uploads PDF.
3. Intake extracts part, batch, defect, specification, observed value, rejected quantity and due date.
4. UI shows extracted values and missing/uncertain fields.
5. User confirms/corrects; case is created.
6. Orchestrator starts evidence collection.

### Journey B — Evidence investigation
1. User uploads inspection CSV, production log and prior case record.
2. Parser stores file metadata and extracted structured rows.
3. Investigator matches part/batch and stores findings with source row/page.
4. UI shows evidence, conflicts and missing documents.
5. Case waits if required evidence is missing.

### Journey C — Adaptive investigation
1. Initial analysis lists machine/tool wear and measurement-system issues as hypotheses, not facts.
2. Calibration certificate is requested.
3. User uploads certificate.
4. New run checks certificate validity/date/equipment ID against complaint context.
5. If certificate indicates calibration was valid, the relevant hypothesis confidence/status is revised; prior hypothesis and run remain in history.
6. Investigator/Planner examines remaining evidence and identifies next missing proof.

### Journey D — Action review and report
1. Planner proposes containment and corrective/preventive actions.
2. Quality manager approves/rejects/requests changes.
3. Approved tasks receive owner, due date and required completion evidence.
4. Execution role tracks task status and reviews uploaded proof.
5. Report generator prepares D0–D8 draft.
6. Reviewer approves/rejects final report; only approved report can be marked ready for closure.

## 8. Page requirements
| Page | Purpose | MVP elements |
|---|---|---|
| Dashboard | Quality operations overview | Open cases, investigation, pending approvals, overdue tasks, recent activity |
| Complaint Intake | Start case | Complaint text/PDF, key fields, evidence upload, validation |
| Investigation Workspace | Primary demo screen | Case summary, run timeline, findings, missing evidence, hypotheses, actions |
| Evidence Vault | Inspect source data | Files, type, batch match, extracted rows, source refs, status |
| Root Cause Analysis | Review reasoning | Defect statement, 5-Why, Fishbone, hypotheses, supporting/conflicting evidence, missing proof |
| Corrective Actions | Execute reviewed plan | Task, owner, due date, status, approval, required proof |
| 8D Report | Review response | D0–D8, evidence references, unresolved items, version, approval/export |
| Agent Activity | Auditability | Specialist, tool, timestamp, input/output summary, status |
| Login/Landing | Entry/product identity | Demo access or simple login; avoid elaborate marketing page |

Visual direction: serious industrial SaaS; calm neutral surfaces, high-contrast typography, restrained blue/teal accent, clear status colors, dense but readable data tables. No generic chatbot-first layout.

## 9. Functional requirements
- FR-01: Case create/update/list/detail with unique case number.
- FR-02: Complaint extraction returns schema-valid JSON and field-level confidence/uncertainty.
- FR-03: User confirms/corrects extracted fields before case activation.
- FR-04: Evidence files are validated, stored and associated with a case.
- FR-05: CSV parser supports documented headers and flags unknown/missing headers.
- FR-06: PDF extraction retains page references; scanned PDFs are flagged as unsupported/OCR-needed in MVP.
- FR-07: Findings link to source file and page/row.
- FR-08: Batch/part matching is deterministic and exact/normalized; ambiguous matches are flagged.
- FR-09: Hypotheses include supporting evidence, contradictory evidence, missing proof and status.
- FR-10: Action tasks are proposed first; approval is separately recorded.
- FR-11: New evidence starts a new run and preserves prior runs/findings.
- FR-12: Report versions are immutable snapshots.
- FR-13: Tool calls and state transitions are logged.
- FR-14: Authorization and workflow-state checks occur server-side.

## 10. Non-functional requirements
- Security: secrets server-side; password hashes; authorization on every protected route; file validation.
- Reliability: bounded retries; idempotency for run-start and approval operations; clear failed states.
- Traceability: source refs and immutable history for approvals/reports.
- Performance: show progress; avoid sending entire files to LLM; parse/store first, retrieve relevant snippets.
- Maintainability: modular monolith, service boundaries, migrations, structured logs.
- Usability: clear statuses, no hidden AI actions, accessible contrast and responsive layouts.
- Privacy: demo data synthetic; production retention/access policy to be defined before pilots.

## 11. Acceptance criteria / Definition of Done
MVP is accepted only when:
1. Complaint fields persist and can be reviewed.
2. Uploaded evidence is stored and parsed.
3. Investigator searches actual uploaded data, not hardcoded findings.
4. Each material finding shows exact source file and page/row.
5. Missing/contradictory evidence is surfaced.
6. Hypotheses remain unverified until reviewer decision.
7. Proposed actions cannot become completed without workflow evidence.
8. Approve/reject decisions and comments persist.
9. New calibration evidence starts a new run; previous hypothesis remains visible.
10. 8D draft includes evidence refs and pending information.
11. Activity timeline reflects actual backend tool executions.
12. No physical operation or external communication is autonomously executed.

## 12. Product metrics
Measure intake time, evidence discovery time, missing-evidence detection, percentage of source-linked findings, tool success, re-investigation after new evidence, approval/rejection rate, task completion proof rate and 8D preparation time. Use synthetic data only to demonstrate instrumentation, not customer ROI.

## 13. Commercial assumptions to validate
Proposed pricing hypotheses: Starter ₹1,999/month; Growth ₹5,999/month; Professional ₹12,999/month; consultant plan from ₹9,999/month; setup ₹5,000–₹25,000. These are unvalidated test points. Validate willingness to pay, case volume, staff-hours saved, buyer and existing QMS stack through interviews and paid pilots.

## 14. Decisions locked / open
**Locked:** SME supplier beachhead; evidence-led investigation; React + standard CSS, Node/Express, MySQL, Gemini; one orchestrator/four logical specialists; upload-first; human approval; MB-204 synthetic demo.
**Open before production:** OCR strategy, tenancy model, data retention, file storage provider, email/ERP integrations, billing, SSO, regulatory/customer security requirements, commercial pricing.
