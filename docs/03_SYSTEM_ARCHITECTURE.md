# ResolveIQ — System Architecture
**Architecture decision:** modular monolith + one orchestrator + four logical specialist roles.

## 1. Architecture objectives
Ship an end-to-end evidence-led workflow within an 8–12 hour hackathon while preserving a path to a secure SME SaaS. Keep deployment and debugging manageable for one developer.

## 2. High-level architecture
```mermaid
flowchart TD
  UI[React + Vite + standard CSS] --> API[Express REST API]
  API --> AUTH[Auth / RBAC / Validation]
  API --> CASE[Case & Workflow Services]
  API --> FILE[File Upload & Parsing]
  CASE --> ORCH[Central Orchestrator]
  FILE --> STORE[(Local demo storage / object storage later)]
  FILE --> PARSE[PDF text + CSV parser]
  ORCH --> INTAKE[Intake & Triage role]
  ORCH --> EVID[Evidence Investigator role]
  ORCH --> RCA[Root Cause & Action Planner role]
  ORCH --> EXEC[Execution & 8D role]
  INTAKE --> TOOLS[Allowlisted backend tools]
  EVID --> TOOLS
  RCA --> TOOLS
  EXEC --> TOOLS
  TOOLS --> DB[(MySQL)]
  CASE --> DB
  ORCH --> GEMINI[Gemini API]
  TOOLS --> AUDIT[Agent runs / logs / state transitions]
  AUDIT --> DB
  UI <-->|polling| API
```

## 3. Technology baseline
- Frontend: React + Vite + JavaScript, standard CSS (no Tailwind).
- Backend: Node.js + Express, JavaScript.
- Database: MySQL 8-compatible schema.
- AI: Gemini API through server-side service.
- Validation: Zod or Joi for request/tool schemas.
- Auth: bcrypt password hashing + JWT in secure httpOnly cookie where feasible; for local demo, document chosen storage and risk.
- Upload: Multer with allowlisted MIME/extensions and size caps.
- PDF: pdf-parse or equivalent text extraction; scanned PDF flagged for OCR rather than hallucinated.
- CSV: Papa Parse or csv-parse.
- Report: HTML template to PDF (or printable HTML for hackathon).
- Frontend data: fetch/axios; polling for agent run status.
- Tests: Node test runner/Jest/Vitest + Supertest; prioritize service and workflow tests.

## 4. Backend modules
```text
backend/src/
  app.js
  server.js
  config/
  middleware/        auth, role, validation, upload, error
  routes/            auth, cases, evidence, agents, actions, reports
  controllers/
  services/          case, evidence, parser, orchestrator, approval, report
  agents/            prompts, schemas, specialists
  tools/             narrow allowlisted functions
  repositories/      SQL access
  validators/
  utils/
  storage/
```
Keep one deployable Express app. Modules are code boundaries, not services.

## 5. Frontend modules
```text
frontend/src/
  app/ routes, providers
  components/ shared UI
  layouts/ AppShell
  pages/ Dashboard, Intake, CaseWorkspace, Evidence, RCA, Actions, Report, Activity
  features/ cases, evidence, agents, actions, reports
  services/ api client
  styles/ tokens.css, global.css, components.css
```

## 6. Request and execution flow
1. Browser calls Express endpoint.
2. Middleware authenticates, authorizes and validates input.
3. Controller calls domain service.
4. Service reads/writes MySQL through repository functions.
5. Orchestrator loads persisted case state and relevant evidence snippets.
6. Gemini receives role prompt, constrained context and declared tools.
7. Model may request a tool; backend validates tool name, schema, actor, case state and permission.
8. Backend executes deterministic function and stores result/log.
9. Orchestrator supplies result to model for next bounded step.
10. Final structured output is schema-validated and persisted.
11. UI polls run endpoint and renders actual persisted events.

## 7. AI vs deterministic responsibilities
**AI:** complaint language extraction; summarization; candidate evidence interpretation; 5-Why/Fishbone drafts; hypothesis generation; action suggestions; report narrative.
**Deterministic code:** authentication, permissions, SQL, exact part/batch matching, tolerance calculations, severity rules (configured), state transitions, due dates, approval, versioning, audit logs, file validation, report completeness gates.
AI cannot decide that a physical action occurred or that a reviewer approved something.

## 8. Orchestration model
Use a bounded sequential state machine, not open-ended agent loops. One run has `max_steps` (e.g. 8 tool/model turns), timeout and one schema-repair retry. Persist each specialist step. Stop at missing information, approval pending, terminal state or limit reached. Re-run from evidence review when new evidence is attached.

## 9. File pipeline
Upload -> validate size/type -> generate UUID filename -> store outside public web root -> record metadata -> parse -> persist extracted rows/text -> index searchable fields -> investigator retrieves relevant snippets -> save findings with source references.
MVP supports text PDFs and CSVs with documented headers. Scanned PDFs and complex Excel workbooks are explicit unsupported/needs-OCR states.

## 10. Storage and deployment
Hackathon: local storage directory excluded from Git; MySQL local/hosted; `.env` secrets; single Node process; frontend static build.
Production: private object storage, signed download URLs, backups, encryption at rest/in transit, retention/deletion policy, monitoring and tenant isolation. Do not build Kubernetes/microservices for this product stage.

## 11. Reliability
- Unique idempotency key for start-run and approvals.
- DB transaction for approval + status change.
- Bounded retries and request timeouts.
- Failed run retains error code and safe summary.
- Parser errors do not become empty “successful” evidence.
- Model output parsed and validated before state mutation.
- Audit records committed for every tool and state transition.

## 12. Key architecture risks
Prompt/tool loops can stall; control with max steps. PDF parsing can fail; show parse status. Incorrect batch matching can mislead; exact matching and human confirmation. Model may overstate causes; require evidence and reviewer. Large files increase cost; chunk/retrieve only relevant records.
