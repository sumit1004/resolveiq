-- ResolveIQ MVP schema | MySQL 8+
-- Synthetic/demo project. Apply to an empty database.
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS case_events, evidence_requests, approvals, reports, action_tasks,
 root_cause_hypotheses, agent_logs, agent_runs, evidence_findings, evidence_files, cases, users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role ENUM('admin','quality_manager','production_manager','inspection_engineer','reviewer') NOT NULL,
 is_active TINYINT(1) NOT NULL DEFAULT 1,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE cases (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_number VARCHAR(40) NOT NULL UNIQUE,
 customer_name VARCHAR(190) NULL,
 customer_complaint_ref VARCHAR(100) NULL,
 part_number VARCHAR(100) NOT NULL,
 batch_number VARCHAR(100) NOT NULL,
 defect_description TEXT NOT NULL,
 specification VARCHAR(255) NULL,
 nominal_value DECIMAL(14,5) NULL,
 lower_limit DECIMAL(14,5) NULL,
 upper_limit DECIMAL(14,5) NULL,
 observed_value DECIMAL(14,5) NULL,
 measurement_unit VARCHAR(30) NULL,
 rejected_quantity INT UNSIGNED NOT NULL DEFAULT 0,
 severity ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
 status ENUM('new','intake_processing','needs_information','case_created','evidence_collection','waiting_for_evidence','root_cause_analysis','action_plan_review','action_execution','action_verification','report_draft','final_approval','ready_for_closure','closed','on_hold','failed') NOT NULL DEFAULT 'new',
 due_date DATETIME(3) NULL,
 created_by BIGINT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_cases_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
 INDEX idx_cases_status_due (status,due_date),
 INDEX idx_cases_part_batch (part_number,batch_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE evidence_files (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 original_name VARCHAR(255) NOT NULL,
 stored_name VARCHAR(255) NOT NULL UNIQUE,
 mime_type VARCHAR(120) NOT NULL,
 file_size_bytes BIGINT UNSIGNED NOT NULL,
 storage_path VARCHAR(500) NOT NULL,
 document_type VARCHAR(80) NULL,
 parse_status ENUM('uploaded','parsing','parsed','needs_ocr','unsupported','failed') NOT NULL DEFAULT 'uploaded',
 parse_summary TEXT NULL,
 uploaded_by BIGINT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_evidence_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_evidence_uploader FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
 INDEX idx_evidence_case_created (case_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE evidence_findings (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 file_id BIGINT UNSIGNED NOT NULL,
 finding_type VARCHAR(60) NOT NULL,
 finding_text TEXT NOT NULL,
 extracted_value VARCHAR(255) NULL,
 source_reference VARCHAR(120) NOT NULL,
 confidence_label ENUM('low','medium','high','not_assessed') NOT NULL DEFAULT 'not_assessed',
 structured_data JSON NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_find_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_find_file FOREIGN KEY (file_id) REFERENCES evidence_files(id) ON DELETE CASCADE,
 INDEX idx_find_case_file (case_id,file_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE agent_runs (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 run_type ENUM('initial','reinvestigation','report','verification') NOT NULL,
 specialist VARCHAR(60) NULL,
 status ENUM('queued','running','waiting','completed','failed','cancelled') NOT NULL DEFAULT 'queued',
 input_state VARCHAR(60) NULL,
 output_state VARCHAR(60) NULL,
 trigger_evidence_ids JSON NULL,
 started_at DATETIME(3) NULL,
 finished_at DATETIME(3) NULL,
 error_summary TEXT NULL,
 idempotency_key VARCHAR(100) NULL UNIQUE,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_run_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 INDEX idx_run_case_started (case_id,started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE agent_logs (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 run_id BIGINT UNSIGNED NOT NULL,
 event_type ENUM('specialist_started','tool_call','tool_result','model_result','state_transition','warning','error') NOT NULL,
 tool_name VARCHAR(100) NULL,
 input_json JSON NULL,
 output_json JSON NULL,
 status ENUM('success','failed','info','warning') NOT NULL DEFAULT 'info',
 duration_ms INT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_log_run FOREIGN KEY (run_id) REFERENCES agent_runs(id) ON DELETE CASCADE,
 INDEX idx_log_run_created (run_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE root_cause_hypotheses (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 run_id BIGINT UNSIGNED NULL,
 version INT UNSIGNED NOT NULL,
 category VARCHAR(60) NOT NULL,
 hypothesis TEXT NOT NULL,
 rationale TEXT NULL,
 supporting_evidence_json JSON NULL,
 contradicting_evidence_json JSON NULL,
 missing_proof_json JSON NULL,
 status ENUM('proposed','needs_evidence','accepted_by_reviewer','rejected_by_reviewer','superseded') NOT NULL DEFAULT 'proposed',
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_hyp_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_hyp_run FOREIGN KEY (run_id) REFERENCES agent_runs(id) ON DELETE SET NULL,
 UNIQUE KEY uq_hyp_version (case_id,version),
 INDEX idx_hyp_case_status (case_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE action_tasks (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 title VARCHAR(255) NOT NULL,
 description TEXT NULL,
 action_type ENUM('containment','corrective','preventive','verification') NOT NULL,
 owner_id BIGINT UNSIGNED NULL,
 owner_label VARCHAR(120) NULL,
 due_date DATETIME(3) NULL,
 status ENUM('proposed','approved','rejected','in_progress','submitted_for_verification','verified','overdue','cancelled') NOT NULL DEFAULT 'proposed',
 approval_status ENUM('pending','approved','rejected','changes_requested') NOT NULL DEFAULT 'pending',
 required_proof TEXT NULL,
 completion_evidence_id BIGINT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_task_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_task_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL,
 CONSTRAINT fk_task_proof FOREIGN KEY (completion_evidence_id) REFERENCES evidence_files(id) ON DELETE SET NULL,
 INDEX idx_task_case_status_due (case_id,status,due_date),
 INDEX idx_task_owner_status (owner_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE reports (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 report_type VARCHAR(40) NOT NULL DEFAULT '8D',
 version INT UNSIGNED NOT NULL,
 report_data JSON NOT NULL,
 status ENUM('draft','pending_approval','approved','rejected','superseded') NOT NULL DEFAULT 'draft',
 created_by BIGINT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_report_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_report_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
 UNIQUE KEY uq_report_version (case_id,report_type,version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE approvals (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 action_id BIGINT UNSIGNED NULL,
 report_id BIGINT UNSIGNED NULL,
 approval_type ENUM('root_cause','action_plan','action_task','final_report','containment') NOT NULL,
 reviewer_id BIGINT UNSIGNED NOT NULL,
 decision ENUM('approved','rejected','changes_requested') NOT NULL,
 comments TEXT NULL,
 decided_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_approval_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_approval_action FOREIGN KEY (action_id) REFERENCES action_tasks(id) ON DELETE SET NULL,
 CONSTRAINT fk_approval_report FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE SET NULL,
 CONSTRAINT fk_approval_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE RESTRICT,
 INDEX idx_approval_case_date (case_id,decided_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE evidence_requests (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 request_text TEXT NOT NULL,
 requested_from VARCHAR(120) NULL,
 status ENUM('open','fulfilled','cancelled') NOT NULL DEFAULT 'open',
 resolved_by_file_id BIGINT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 resolved_at DATETIME(3) NULL,
 CONSTRAINT fk_request_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_request_file FOREIGN KEY (resolved_by_file_id) REFERENCES evidence_files(id) ON DELETE SET NULL,
 INDEX idx_request_case_status (case_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE case_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 case_id BIGINT UNSIGNED NOT NULL,
 actor_type ENUM('user','agent','system') NOT NULL,
 actor_id BIGINT UNSIGNED NULL,
 event_type VARCHAR(80) NOT NULL,
 from_status VARCHAR(60) NULL,
 to_status VARCHAR(60) NULL,
 details_json JSON NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CONSTRAINT fk_event_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
 CONSTRAINT fk_event_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
 INDEX idx_event_case_created (case_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
