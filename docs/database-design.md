# ResolveIQ — Database Design (Phase 1A)

## 1. Engine, Encoding & UUID Strategy

- **Engine:** MySQL 8+ with `InnoDB` for ACID transactions and foreign key enforcement.
- **Character Set:** `utf8mb4` with `utf8mb4_unicode_ci` collation.
- **UUID Strategy:** All primary keys (`id`) and foreign key references use `CHAR(36)` storing standard lowercase UUID v4 strings generated in Node.js via `crypto.randomUUID()`. This keeps IDs globally unique, non-enumerable in URLs, and directly readable in SQL diagnostics and JSON payloads.

## 2. Initial Tables

### `schema_migrations`
Tracks applied SQL migrations in `database/migrations/` using `filename` (unique), `checksum` (SHA-256), and `applied_at`.

### `users`
Stores application users and RBAC roles.
- **Key Columns:** `id` (PK), `full_name`, `email` (UNIQUE), `password_hash` (bcrypt), `role` (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`, `reviewer`), `department`, `designation`, `status` (`active`, `inactive`, `suspended`), `last_login_at`, `created_at`, `updated_at`.
- **Indexes:** `uq_users_email`, `idx_users_email`.

### `cases`
Stores supplier quality complaint cases and dimensional/quantity metrics.
- **Key Columns:** `id` (PK), `case_number` (UNIQUE, e.g. `RQ-2026-0001`), `customer_name`, `supplier_name`, `part_number`, `part_description`, `batch_number`, `defect_category`, `defect_description`, `rejected_quantity`, `inspected_quantity`, `measurement_value`, `measurement_unit`, `tolerance_min`, `tolerance_max`, `complaint_reference`, `complaint_date`, `response_deadline`, `severity` (`low`, `medium`, `high`, `critical`), `status` (16-state workflow enum), `assigned_to` (FK -> `users.id`), `created_by` (FK -> `users.id`), `additional_notes`, `created_at`, `updated_at`.
- **Indexes:** `uq_cases_case_number`, `idx_cases_case_number`, `idx_cases_status`, `idx_cases_severity`, `idx_cases_batch_number`, `idx_cases_part_number`, `idx_cases_assigned_to`, `idx_cases_created_at`.

### `evidence_files`
Tracks uploaded complaint and inspection documents stored in private storage.
- **Key Columns:** `id` (PK), `case_id` (FK -> `cases.id`), `original_filename`, `stored_filename` (UNIQUE), `storage_path`, `mime_type`, `file_extension`, `file_size`, `document_type`, `processing_status` (`uploaded`, `parsing`, `parsed`, `needs_ocr`, `unsupported`, `failed`), `uploaded_by` (FK -> `users.id`), `created_at`, `updated_at`.
- **Indexes:** `uq_evidence_stored_filename`, `idx_evidence_files_case_id`.

### `agent_runs`
Records AI specialist execution runs for auditability and state tracking.
- **Key Columns:** `id` (PK), `case_id` (FK -> `cases.id`), `agent_name`, `run_type` (`initial`, `reinvestigation`, `report`, `verification`), `status` (`queued`, `running`, `waiting`, `completed`, `failed`, `cancelled`), `input_snapshot` (JSON), `output_json` (JSON), `prompt_version`, `model_name`, `started_at`, `completed_at`, `error_message`, `created_at`.
- **Indexes:** `idx_agent_runs_case_id`.

### `agent_logs`
Records granular step-by-step events and tool calls within an `agent_run`.
- **Key Columns:** `id` (PK), `agent_run_id` (FK -> `agent_runs.id`), `case_id` (FK -> `cases.id`), `event_type` (`specialist_started`, `tool_call`, `tool_result`, `model_result`, `state_transition`, `warning`, `error`), `tool_name`, `message`, `input_json` (JSON), `output_json` (JSON), `status` (`success`, `failed`, `info`, `warning`), `created_at`.
- **Indexes:** `idx_agent_logs_agent_run_id`, `idx_agent_logs_case_id`.

## 3. Relationships & Deletion Policies

- `cases.assigned_to` & `cases.created_by` -> `users.id` (`ON DELETE SET NULL`): Preserves case history if a user account is removed.
- `evidence_files.uploaded_by` -> `users.id` (`ON DELETE SET NULL`).
- `evidence_files.case_id` -> `cases.id` (`ON DELETE RESTRICT`): Prevents accidental deletion of cases with attached evidence.
- `agent_runs.case_id` -> `cases.id` (`ON DELETE RESTRICT`): Preserves AI audit trail.
- `agent_logs.agent_run_id` -> `agent_runs.id` & `agent_logs.case_id` -> `cases.id` (`ON DELETE RESTRICT`): No cascading deletion for audit-related records.

## 4. Future Database Expansion

Subsequent phases will add tables documented in `docs/04_DATABASE_DESIGN.md`: `evidence_findings`, `root_cause_hypotheses`, `action_tasks`, `reports`, `approvals`, `evidence_requests`, and `case_events` using the same `CHAR(36)` UUID and `ON DELETE RESTRICT` audit conventions.
