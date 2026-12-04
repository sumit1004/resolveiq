# ResolveIQ — Database Design
**Database:** MySQL · **Migration-first** · **One workspace for hackathon**

## 1. Conventions
- `BIGINT UNSIGNED` primary keys; `DATETIME(3)` UTC timestamps.
- InnoDB, `utf8mb4`.
- Foreign keys and indexes for case-scoped queries.
- Store searchable fields in columns; use JSON only for flexible snapshots/AI payloads.
- Never overwrite historical hypothesis, approval or report versions.
- `proposed`, `approved`, `in_progress`, `submitted_for_verification`, `verified`, `rejected` are distinct states.

## 2. Entity relationship overview
```mermaid
erDiagram
 USERS ||--o{ CASES : owns
 CASES ||--o{ EVIDENCE_FILES : has
 CASES ||--o{ EVIDENCE_FINDINGS : contains
 EVIDENCE_FILES ||--o{ EVIDENCE_FINDINGS : supports
 CASES ||--o{ AGENT_RUNS : executes
 AGENT_RUNS ||--o{ AGENT_LOGS : records
 CASES ||--o{ ROOT_CAUSE_HYPOTHESES : evaluates
 CASES ||--o{ ACTION_TASKS : tracks
 USERS ||--o{ ACTION_TASKS : assigned
 CASES ||--o{ APPROVALS : requires
 ACTION_TASKS ||--o{ APPROVALS : reviewed
 CASES ||--o{ REPORTS : versions
 USERS ||--o{ APPROVALS : decides
```

## 3. Tables
| Table | Important fields | Notes |
|---|---|---|
| users | id, name, email, password_hash, role, is_active | Agent is a system actor, not a login |
| cases | case_number, customer, part_number, batch_number, defect, specification, observed_value, rejected_qty, severity, status, due_date | Main case |
| evidence_files | case_id, original_name, stored_name, mime_type, size_bytes, storage_path, parse_status, uploaded_by | Private storage |
| evidence_findings | case_id, file_id, finding_type, finding_text, source_reference, extracted_value, confidence_label | Every finding has source |
| agent_runs | case_id, run_type, specialist, status, input_state, output_state, started_at, finished_at, error_summary | Persist each run |
| agent_logs | run_id, event_type, tool_name, input_json, output_json, status, duration_ms | Redact sensitive data |
| root_cause_hypotheses | case_id, run_id, category, hypothesis, rationale, supporting_evidence_json, contradicting_evidence_json, missing_proof_json, status, version | Never overwrite prior version |
| action_tasks | case_id, title, description, action_type, owner_id, owner_label, due_date, status, approval_status, required_proof, completion_evidence_id | Proposed first |
| approvals | case_id, action_id nullable, report_id nullable, approval_type, reviewer_id, decision, comments, decided_at | Immutable decision history |
| reports | case_id, report_type, version, report_data JSON, status, created_by | Snapshot |
| case_events | case_id, actor_type, actor_id, event_type, from_status, to_status, details_json | Timeline and audit |
| evidence_requests | case_id, request_text, requested_from, status, resolved_by_file_id | Track missing records |

## 4. State vocabularies
Case: `new`, `intake_processing`, `needs_information`, `case_created`, `evidence_collection`, `waiting_for_evidence`, `root_cause_analysis`, `action_plan_review`, `action_execution`, `action_verification`, `report_draft`, `final_approval`, `ready_for_closure`, `closed`, `on_hold`, `failed`.
Evidence parse: `uploaded`, `parsing`, `parsed`, `needs_ocr`, `unsupported`, `failed`.
Agent run: `queued`, `running`, `waiting`, `completed`, `failed`, `cancelled`.
Hypothesis: `proposed`, `needs_evidence`, `accepted_by_reviewer`, `rejected_by_reviewer`, `superseded`.
Action: `proposed`, `approved`, `rejected`, `in_progress`, `submitted_for_verification`, `verified`, `overdue`, `cancelled`.
Approval: `pending`, `approved`, `rejected`, `changes_requested`.

## 5. Data integrity rules
1. Each run belongs to one case.
2. Each finding references the file it came from.
3. Each hypothesis stores the run/version that produced it.
4. Proposed action is not executable/complete until approved.
5. `verified` action requires completion evidence and reviewer verification.
6. Approval decisions are append-only; corrections create a new decision record.
7. Report version increments; prior versions remain immutable.
8. Every status change writes a `case_events` row.
9. Every file path is server-generated and never accepted directly from client.
10. Deleting a user must not erase audit history; deactivate or anonymize according to policy.

## 6. Indexes
- `cases(case_number)` unique
- `cases(status, due_date)`, `cases(part_number, batch_number)`
- `evidence_files(case_id, created_at)`
- `evidence_findings(case_id, file_id)`
- `agent_runs(case_id, started_at)`
- `agent_logs(run_id, created_at)`
- `root_cause_hypotheses(case_id, version)`
- `action_tasks(case_id, status, due_date)`, `action_tasks(owner_id, status)`
- `approvals(case_id, decided_at)`
- `reports(case_id, version)` unique
- `case_events(case_id, created_at)`

## 7. Migration strategy
Use numbered SQL migrations; never edit an already-applied migration. Seed only synthetic demo records. Production schema additions require forward migrations and backup. `schema.sql` is a consolidated fresh-install schema for the MVP; `seed.sql` creates demo roles/case and does not contain real credentials.
