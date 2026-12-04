# ResolveIQ — Agent Architecture & Workflow
**Pattern:** central orchestrator + four specialist roles + deterministic tool layer.

## 1. Design decision
The four agents are logical specialists within one Node/Express application, not four deployed services. One orchestrator owns state, sequencing, tool permissions, retry limits and human approval gates.

## 2. Specialist responsibilities
### A. Intake & Triage
Input: complaint PDF text, pasted email or form values.
Extract: customer, reference, received date, part, batch, defect, specification, nominal/lower/upper limits, observed value, rejected quantity, requested response, deadline, missing fields.
Tools: `extract_complaint`, `validate_complaint`, `create_case`, `classify_severity`, `get_case_history`.
Output: normalized complaint JSON, field-level uncertainty, missing info, recommended next step.
Boundary: extraction and draft classification only; user confirms case facts.

### B. Evidence Investigator
Input: case facts + parsed PDF/CSV metadata and relevant rows.
Tasks: exact part/batch match; inspection summary; production record lookup; previous-case similarity; contradictions; missing evidence; source references.
Tools: `search_evidence`, `get_evidence_details`, `match_batch_records`, `find_similar_cases`, `create_evidence_request`, `save_finding`.
Output: findings, evidence links, conflicting values, missing records, evidence sufficiency.
Boundary: no invented rows or causal conclusion; fuzzy similarity is labelled as candidate.

### C. Root Cause & Action Planner
Input: confirmed defect statement + evidence findings + gaps.
Tasks: draft 5-Why, Fishbone across Machine/Method/Material/Measurement/Manpower/Environment, occurrence and escape-cause hypotheses, containment/corrective/preventive action recommendations, verification criteria.
Tools: `generate_5why`, `generate_fishbone`, `check_cause_evidence`, `generate_action_plan`, `create_action_task`, `request_cause_verification`.
Output: hypothesis versions, support/counter-evidence, missing proof, actions and verification plan.
Boundary: hypotheses remain proposed/unverified; reviewer approves conclusions and action plan.

### D. Execution & 8D Compliance
Input: human-approved action plan and report context.
Tasks: create/assign tasks, check due dates, draft follow-ups, inspect submitted proof, check 8D completeness, create report draft and approval request.
Tools: `create_action_task`, `assign_task`, `update_task_status`, `check_deadlines`, `draft_followup`, `verify_action_evidence`, `generate_8d_report`, `request_final_approval`.
Boundary: no physical quarantine, machine stop, shipment hold or external message send; completion needs proof and reviewer verification.

## 3. Orchestrator responsibilities
- Load persisted case and latest run state.
- Select next specialist based on deterministic state machine.
- Provide only relevant case fields and retrieved evidence snippets.
- Validate model output against JSON schema.
- Execute only allowlisted tools after backend authorization.
- Persist model/tool steps and transitions.
- Stop on missing information, approval gate, error or step limit.
- Resume targeted stage when new evidence arrives.
- Maintain version history; never erase rejected hypotheses/actions.

## 4. State machine
```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> INTAKE_PROCESSING
  INTAKE_PROCESSING --> NEEDS_INFORMATION: required fields missing
  NEEDS_INFORMATION --> INTAKE_PROCESSING: user supplies details
  INTAKE_PROCESSING --> CASE_CREATED: user confirms
  CASE_CREATED --> EVIDENCE_COLLECTION
  EVIDENCE_COLLECTION --> WAITING_FOR_EVIDENCE: critical gap/conflict
  WAITING_FOR_EVIDENCE --> EVIDENCE_COLLECTION: new file arrives
  EVIDENCE_COLLECTION --> ROOT_CAUSE_ANALYSIS: sufficient for draft analysis
  ROOT_CAUSE_ANALYSIS --> ACTION_PLAN_REVIEW
  ACTION_PLAN_REVIEW --> ROOT_CAUSE_ANALYSIS: changes requested
  ACTION_PLAN_REVIEW --> ACTION_EXECUTION: approved plan
  ACTION_EXECUTION --> ACTION_VERIFICATION
  ACTION_VERIFICATION --> ACTION_EXECUTION: proof insufficient
  ACTION_VERIFICATION --> REPORT_DRAFT: required actions verified or explicitly pending
  REPORT_DRAFT --> FINAL_APPROVAL
  FINAL_APPROVAL --> REPORT_DRAFT: rejected/changes requested
  FINAL_APPROVAL --> READY_FOR_CLOSURE: approved
```

## 5. Run loop and guardrails
Recommended MVP limits: max 8 model/tool turns per run; max one schema-repair retry; explicit per-call timeout; max file size 10 MB; only relevant snippets sent to model. If limit reached, save partial result and set `waiting`/`failed` with next action. Never loop until the model says stop.

## 6. Adaptation example
Initial inspection data suggests 3 of 15 measurements exceed 10.10 mm. Tool wear and measurement-system error are candidate hypotheses. Calibration certificate is missing. After certificate upload, deterministic parser extracts equipment ID, calibration date, validity date and result. If the certificate covers the relevant equipment and date and is valid, the measurement-system hypothesis is weakened, not automatically eliminated. The planner records why confidence/status changed, retains old version and examines tool wear/process setup/inspection method. No conclusion is verified until reviewer approval.

## 7. Human approval matrix
| Operation | Agent may draft | Human approval required |
|---|---:|---:|
| Extract complaint | Yes | Confirm uncertain fields |
| Search/read uploaded evidence | Yes | No |
| Save source-linked finding | Yes | Review if material |
| Draft root-cause hypothesis | Yes | Yes, before accepted/verified |
| Recommend containment | Yes | Yes before real-world execution |
| Create proposed action | Yes | Yes before execution |
| Assign owner/deadline | Suggest | Authorized manager confirms |
| Draft follow-up | Yes | Yes before sending externally |
| Verify completion | Analyse proof | Reviewer marks verified |
| Generate 8D draft | Yes | Final reviewer approval |
| Quarantine/stop machine/hold shipment | No | Outside product tool scope |

## 8. Failure handling
- PDF parse failure: mark failed/needs OCR; ask for text PDF or CSV.
- CSV headers unknown: request column mapping; do not guess.
- Batch mismatch: quarantine finding from analysis and flag conflict.
- Invalid model JSON: one repair attempt, then fail safely.
- Tool failure: persist failure, do not claim success.
- Contradictory evidence: preserve both sources.
- API timeout/rate limit: bounded retry with backoff; run can resume.
- Safety-critical recommendation: human escalation.

## 9. Persistence model
Persist run, specialist step, tool call, safe input/output summaries, status transition, hypothesis version and approval. New evidence creates a new run linked to triggering file IDs. Do not rely on in-memory conversation history for workflow state.
