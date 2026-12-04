# ResolveIQ — REST API Specification
**Base path:** `/api/v1` (use version prefix from day one) · **Content type:** JSON except multipart uploads.

## 1. API conventions
- Auth: secure session/JWT; all case routes require authentication.
- IDs: numeric DB IDs in MVP; never trust workspace/case ownership from client.
- Success envelope: `{ "data": ..., "meta": ... }`.
- Error envelope: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] }, "requestId": "..." }`.
- Dates: ISO-8601 UTC.
- Pagination: `?page=1&limit=20`; cap limit at 100.
- All mutations validate schema and authorization server-side.

## 2. Endpoint catalogue
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/login` | Login |
| POST | `/auth/logout` | Logout |
| GET | `/auth/me` | Current user |
| GET/POST | `/cases` | List/create |
| GET/PATCH | `/cases/:caseId` | Detail/update |
| POST | `/cases/:caseId/evidence` | Upload PDF/CSV |
| GET | `/cases/:caseId/evidence` | List evidence |
| GET | `/evidence/:fileId` | File metadata/findings |
| GET | `/evidence/:fileId/download` | Authorized download |
| POST | `/cases/:caseId/investigate` | Start initial run |
| POST | `/cases/:caseId/reinvestigate` | Start evidence-triggered run |
| GET | `/cases/:caseId/agent-runs` | Run history |
| GET | `/agent-runs/:runId` | Run status |
| GET | `/cases/:caseId/logs` | Timeline |
| GET | `/cases/:caseId/hypotheses` | Hypothesis versions |
| POST | `/cases/:caseId/actions` | Create proposed task |
| PATCH | `/actions/:actionId` | Update permitted task fields |
| POST | `/actions/:actionId/approve` | Approve proposed action |
| POST | `/actions/:actionId/reject` | Reject action |
| POST | `/actions/:actionId/evidence` | Attach completion proof |
| POST | `/actions/:actionId/verify` | Reviewer verifies proof |
| POST | `/cases/:caseId/report` | Generate report draft |
| POST | `/reports/:reportId/submit` | Request final review |
| POST | `/reports/:reportId/approve` | Approve report |
| POST | `/reports/:reportId/reject` | Reject/request changes |
| GET | `/cases/:caseId/reports` | Report versions |

## 3. Core request/response contracts
### Create case
`POST /cases`
```json
{
  "customerName":"Northstar Automotive (synthetic)",
  "customerComplaintRef":"NSTAR-SCAR-204",
  "partNumber":"MB-204",
  "batchNumber":"B-204",
  "defectDescription":"Hole diameter above upper tolerance",
  "specification":"10.00 mm ± 0.10 mm",
  "nominalValue":10.00,
  "lowerLimit":9.90,
  "upperLimit":10.10,
  "observedValue":10.24,
  "rejectedQuantity":120,
  "severity":"high",
  "dueDate":"2026-12-08T12:00:00Z"
}
```
Response: `201` with case object and `caseNumber`. Validation: part/batch/defect required; rejected quantity integer >=0; due date valid; severity allowlist. Do not infer missing values.

### Upload evidence
`POST /cases/:caseId/evidence` multipart fields: `file`, optional `documentType`.
Allowed MVP: PDF, CSV; configurable max size (e.g. 10 MB). Server validates extension + MIME + signature, stores UUID name outside public directory, parses and returns parse status. Reject executable/archive formats.

### Start investigation
`POST /cases/:caseId/investigate`
```json
{ "runMode":"initial", "idempotencyKey":"client-generated-uuid" }
```
Response `202`: `{ "runId": 42, "status":"queued" }`. Server verifies case exists and is eligible; duplicate idempotency key returns existing run.

### Approve action
`POST /actions/:actionId/approve`
```json
{ "comments":"Reviewed and approved for execution." }
```
Only authorized quality manager/reviewer; action must be `proposed`; transaction writes approval and changes status to `approved`.

### Reject action
`POST /actions/:actionId/reject`
```json
{ "comments":"Provide a measurable verification method." }
```
Comments required; preserve rejected decision. Never delete proposed action.

### Re-investigate
`POST /cases/:caseId/reinvestigate`
```json
{ "trigger":"new_evidence", "evidenceFileIds":[12], "idempotencyKey":"uuid" }
```
Only supplied case evidence IDs are accepted; new run begins at evidence review. Prior runs/hypotheses remain.

### Generate report
`POST /cases/:caseId/report`
```json
{ "includePendingItems":true }
```
Creates immutable draft version; incomplete D7/D8 remain pending.

## 4. Status codes
- 200 success; 201 created; 202 queued.
- 400 malformed request; 401 unauthenticated; 403 forbidden; 404 not found.
- 409 invalid state/conflict/idempotency conflict.
- 413 file too large; 415 unsupported media type.
- 422 semantic validation; 429 rate limit; 500 unexpected; 502/503 upstream AI unavailable.

## 5. Role permissions
| Operation | Admin | Quality manager | Production/inspection | Reviewer | Agent |
|---|---:|---:|---:|---:|---:|
| View cases | Yes | Yes | Assigned | Yes | System scope |
| Create complaint | Yes | Yes | No | No | Intake tool |
| Upload evidence | Yes | Yes | Assigned | Yes | Parser/tool |
| Generate investigation | Yes | Yes | No | Yes | Orchestrator |
| Approve root cause/action | No* | Yes | No | Yes | Never |
| Update assigned task | Yes | Yes | Assigned | View | Tool under policy |
| Final report approval | No* | Optional* | No | Yes | Never |
| Manage users | Yes | No | No | No | Never |

`*` Production policy may assign admin/reviewer authority explicitly; hackathon uses seeded quality manager/reviewer. Do not let agent identity approve.

## 6. Polling
`GET /agent-runs/:runId` returns status, current specialist, progress message, timestamps and safe error. Poll every 2–3 seconds while active; stop on terminal status. `GET /cases/:caseId/logs` returns persisted timeline. SSE can be added later.

## 7. API acceptance tests
- Missing required case fields returns 422.
- Unauthorized case access returns 403/404 without leaking existence.
- Invalid file type/oversize returns 415/413.
- Agent cannot call unregistered tool.
- Wrong workflow state blocks action approval.
- Duplicate idempotency key does not create duplicate run.
- Report version is immutable.
- Every mutation has an audit event.
