# ResolveIQ — Development Roadmap & Build Execution Plan

## 1. Build strategy
Ship one vertical slice first: complaint → evidence parsing → source-linked finding → unverified hypothesis → human-approved action → 8D draft. Avoid building all screens before a working workflow exists.

## 2. Repository structure
```text
ResolveIQ/
├── docs/
├── database/
│   ├── migrations/
│   ├── schema.sql
│   └── seed.sql
├── demo-data/
├── frontend/
│   ├── src/app/
│   ├── src/components/
│   ├── src/layouts/
│   ├── src/pages/
│   ├── src/features/
│   ├── src/services/
│   └── src/styles/
├── backend/
│   ├── src/config/
│   ├── src/middleware/
│   ├── src/routes/
│   ├── src/controllers/
│   ├── src/services/
│   ├── src/agents/
│   ├── src/tools/
│   ├── src/repositories/
│   ├── src/validators/
│   └── src/storage/
├── .env.example
└── README.md
```

## 3. Hackathon sprint (12 hours)
| Time | Deliverable | Exit condition |
|---|---|---|
| 0:00–0:45 | Repo, Vite, Express, MySQL, env | App and DB connect |
| 0:45–1:45 | App shell + dashboard/intake UI | Navigate and submit form |
| 1:45–2:45 | Case API + DB | Case persists and appears |
| 2:45–4:00 | Upload + PDF/CSV parsing | Parsed file metadata and rows persist |
| 4:00–5:30 | Evidence search/matching | Source-linked findings appear |
| 5:30–7:00 | Orchestrator + bounded tools | Real run/tool logs persist |
| 7:00–8:00 | RCA hypotheses + adaptive re-run | New evidence creates new run/version |
| 8:00–9:00 | Approval + action tasks | Approve/reject changes state safely |
| 9:00–10:00 | 8D report | Versioned report with gaps/refs |
| 10:00–11:00 | Integration and tests | Full vertical slice passes |
| 11:00–12:00 | Visual polish + demo rehearsal | 3-minute flow repeatable |

If time slips: simplify login, landing, analytics, email, advanced filtering and multi-user collaboration. Do not cut real evidence parsing, source references, adaptive re-investigation, human approval or actual backend tool logs.

## 4. Implementation order (modules)
1. Repository, environment, DB connection and migrations.
2. Core schema, seed user and case.
3. Auth/role middleware (minimal but real).
4. Case CRUD and intake UI.
5. Evidence upload and parser.
6. Deterministic evidence matching/findings.
7. Orchestrator and tool registry.
8. Specialist prompts and schema validation.
9. Hypothesis versioning and adaptive re-investigation.
10. Action proposal, approval and task state.
11. Report generation/versioning.
12. Activity timeline, error states and tests.

## 5. First 10 engineering tickets
- T01: Bootstrap frontend/backend and health check.
- T02: MySQL connection pool and migration runner.
- T03: Users, cases, case events schema.
- T04: Case create/list/detail API.
- T05: Complaint intake UI with validation.
- T06: Private upload endpoint and file metadata.
- T07: PDF/CSV parser and parse status.
- T08: Evidence matching and source-linked findings.
- T09: Agent run/tool log persistence.
- T10: Orchestrator vertical slice for evidence investigation.

## 6. Post-hackathon roadmap
- Weeks 1–2: accounts, workspaces, ownership, stronger audit and access control.
- Weeks 3–4: email intake, reminder drafts, recurring case history.
- Month 2: CSV/ERP/QMS integrations and supplier document exchange.
- Month 3: multi-factory dashboard, trend and repeat-defect detection.
- Months 4–6: consultant workspace, integrations, subscription billing and production hardening.

## 7. Customer validation plan
1. Interview 20 small automotive/precision manufacturers.
2. Speak to quality managers and factory owners.
3. Ask for one anonymized historical SCAR/8D case.
4. Measure current time to gather evidence, prepare response and coordinate actions.
5. Compare assisted workflow; do not assume time savings.
6. Ask what QMS/ERP/document tools are already in use.
7. Test proposed pricing and buyer/budget owner.
8. Offer a paid pilot only when a measurable improvement is demonstrated.
9. Explore quality consultants as distribution channel.
Avoid generic paid ads initially; direct interviews and pilots produce better learning.

## 8. Business model hypotheses
Proposed monthly tiers: Starter ₹1,999; Growth ₹5,999; Professional ₹12,999; Consultant from ₹9,999; setup ₹5,000–₹25,000. All are unvalidated. Track AI/document processing costs, storage, hosting, support and onboarding before claiming margins. Avoid promising enterprise-grade integrations at these prices.

## 9. Demo pitch
Problem: evidence and coordination are scattered.
Demo: complaint extraction → inspect records → identify missing calibration proof → upload certificate → re-investigate → approve action → generate evidence-linked 8D draft.
Close: ResolveIQ coordinates investigation and evidence; qualified humans retain critical decisions.

## 10. Go/no-go gate before coding
- PRD scope approved.
- Six core screen wireframes approved.
- Schema and state machine consistent.
- API contracts agreed.
- Agent output/tool schemas testable.
- Synthetic dataset prepared.
- Security boundaries implemented in design.
- Demo acceptance checklist agreed.
