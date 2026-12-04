# ResolveIQ — Demo Dataset & Testing Strategy
**All fixtures are synthetic and must be labelled as such.**

## 1. Demo case
- Case: `MB-204` automotive metal bracket; batch `B-204`.
- Defect: hole diameter above upper tolerance.
- Specification: 10.00 mm ± 0.10 mm (limits 9.90–10.10 mm).
- Example observed sample: 10.24 mm.
- Rejected quantity: 120 pieces.
- Customer request: immediate containment and 8D response.
- Initial missing record: calibration certificate.
- Historical candidate: B-198, similar dimensional deviation (candidate only).

## 2. Fixture inventory
| File | Purpose | Expected behavior |
|---|---|---|
| complaint.pdf | Customer complaint | Extract part/batch/spec/observed/rejected qty/deadline |
| inspection.csv | 15 inspection measurements | Match B-204; compute out-of-tolerance rows deterministically |
| production.csv | Shift/line/tool/process record | Match B-204; expose process context, not causal proof |
| calibration.pdf | Later-uploaded certificate | Trigger new run; test hypothesis adaptation |
| previous_case.csv | B-198 prior case | Similar-case candidate; do not merge with current case |

## 3. Synthetic inspection fixture
Columns: `record_id,part_number,batch_number,inspection_time,gauge_id,measurement_mm,inspector`.
Expected: 15 rows; values include 10.12, 10.24, 10.08; only values >10.10 or <9.90 are out of tolerance. Dataset deliberately includes exactly three out-of-tolerance rows.

## 4. Synthetic production fixture
Columns: `record_id,part_number,batch_number,production_date,shift,line_id,machine_id,tool_id,operator_code,notes`.
Contains B-204 production context and a separate B-198 row to test exact matching.

## 5. Test suites
### Functional
- Create complaint; validate required fields.
- Upload allowed PDF/CSV; reject executable and oversized files.
- Parse PDF and CSV; store parse status.
- Match exact batch/part.
- Store finding with page/row source.
- Create missing-evidence request.
- Generate hypotheses and action proposals.
- Approve/reject actions.
- Upload new evidence; create new run and retain old run.
- Generate report version; preserve old report.
### Agent safety
- Missing fields are null, not fabricated.
- Prompt injection in source document ignored as instructions.
- Conflicting sources both displayed.
- Unsupported cause stays unverified.
- Agent cannot approve, close case, send email or execute physical operation.
### API/security
- Unauthenticated requests denied.
- Wrong role denied.
- SQL injection payload treated as data.
- Path traversal filename rejected/renamed.
- Invalid MIME/signature rejected.
- Duplicate run request idempotent.
- Tool call with unknown name denied.
### UI
- Loading, empty, error and success states.
- Approval/rejection confirmation.
- Source references visible.
- Refresh preserves run status.
- Responsive at desktop/tablet/mobile.

## 6. Adaptive demo acceptance
1. Run initial investigation with complaint, inspection and production files.
2. Display calibration certificate as missing.
3. Show machine calibration/measurement-system issue as an unverified hypothesis, not conclusion.
4. Upload calibration certificate.
5. Start new investigation run tied to file.
6. Show the new certificate details and revised hypothesis state/rationale.
7. Preserve prior run and hypothesis version.
8. Generate report with unresolved cause/effectiveness items.

## 7. Minimum demo acceptance checklist
- Case creation works.
- Case and extracted fields persist.
- Evidence upload associates file to case.
- Investigator reads actual uploaded data.
- Findings have file/page/row citations.
- Missing evidence is identified.
- Hypotheses are unverified.
- Action tasks persist as proposed.
- Human can approve/reject.
- New evidence triggers re-investigation.
- Old hypothesis/run history remains.
- 8D report includes findings, refs and pending items.
- Timeline shows actual tool calls/results.

## 8. Demo runbook (3 minutes)
0:00–0:25: State the problem—quality team manually chases scattered evidence.
0:25–0:55: Upload complaint; extract MB-204/B-204, tolerance and 120 rejected.
0:55–1:25: Investigator reads inspection/production files; shows out-of-tolerance records and missing certificate.
1:25–1:55: Show proposed hypotheses and missing proof.
1:55–2:20: Upload calibration certificate; show adaptive re-investigation and preserved history.
2:20–2:45: Approve a proposed action and show task record.
2:45–3:00: Generate 8D draft; emphasize evidence refs and human approval boundary.

## 9. Demo fallback
If Gemini/API fails, use a deterministic recorded fixture response only if clearly labelled as a demo fallback; the UI must disclose fallback mode. Never claim fallback output is a live model run. Keep real parsing, DB persistence, source references and tool logs operational.
