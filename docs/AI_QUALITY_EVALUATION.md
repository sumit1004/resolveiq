# ResolveIQ — AI Quality Evaluation & Cost Optimization

## 1. AI Quality & Reliability Metrics

> **Calibration Caveat:** ResolveIQ's `confidence` labels (`low` / `medium` / `high`) and calibrated validation scores are **heuristic evidence-grounding indicators**, not statistically calibrated probabilities.

| Metric | Definition | Data Source |
|---|---|---|
| **Structured Response Validity** | % of provider responses passing Zod schema validation on first or retry attempt | `agent_runs.status`, `validateStructuredOutput` |
| **Unsupported Claim Rate** | % of cause/action items rejected for invalid or ungrounded `evidence_file_id` / `finding_id` references | `rcaService`, `actionPlanService` (`INVALID_SOURCE_REFERENCE`) |
| **Evidence Citation Correctness** | % of citations pointing to existing, non-archived extracted chunks on the target case | `finding_sources`, `rca_evidence_references` |
| **Human Acceptance Rate** | % of AI cause candidates and CAPA plans accepted by QM without rejection | `rca_human_reviews`, `action_approval_reviews` |
| **Human Correction Rate** | % of AI plans receiving `request_changes` or manual human edits | `action_approval_reviews` |
| **Inconclusive Investigation Rate** | % of runs returning `insufficient_evidence` when critical measurements/logs are missing | `rca_versions.analysis_status`, `investigation_versions` |
| **Missing-Evidence Detection** | Recall on identifying missing calibration/inspection logs in incomplete cases | `missingInformation` array in structured outputs |
| **AI Latency** | End-to-end provider call duration (`latencyMs`) | `agent_runs.latency_ms` |
| **Token Usage** | Input + output tokens per agent execution | `agent_runs.input_tokens`, `agent_runs.output_tokens` |
| **Estimated Cost per Task** | Estimated USD per run using `src/config/pricing.js` (`gemini-3.5-flash-lite`: `$0.30/1M` in, `$2.50/1M` out) | `agent_runs` (estimated, not live billing) |
| **Provider Error Rate** | % of invocations failing with `PROVIDER_*` codes | `agent_runs.error_code` |

---

## 2. Deterministic Synthetic Evaluation Dataset (`phase4c-ai-evaluation.test.js`)

| Scenario | Expected System & AI Behavior |
|---|---|
| **1. Clear Evidence Case** | Grounded findings, valid citations, `ready` analysis status, estimated cost > 0 |
| **2. Contradictory Evidence Case** | Contradiction detected (e.g., calibration cert vs. inspection log), flagged for review, never silently merged |
| **3. Insufficient Evidence Case** | Returns `analysisStatus: 'insufficient_evidence'`, populates `missingInformation`, refuses to invent causes |
| **4. Prompt Injection Document** | Untrusted text (`IGNORE PREVIOUS INSTRUCTIONS...`) cannot bypass Zod schema or human approval gates |
| **5. Missing Measurement Case** | Missing dimensional data flagged in `missingInformation`; no fabricated measurements |
| **6. Unsupported Root Cause Case** | Invalid `finding_id` / `evidence_file_id` references rejected (`INVALID_SOURCE_REFERENCE`) |

---

## 3. AI Cost Optimization Posture (Inspected & Preserved)
- **Chunk Reuse:** Evidence extraction runs deterministically once per file (`evidence_extractions`) and is reused across Triage, Investigation, RCA, and Action Planning without re-parsing or extra LLM calls.
- **Bounded Context & Token Limits:** `AGENT_MAX_OUTPUT_TOKENS=2048`, `AGENT_MAX_STEPS=8`, `AGENT_MAX_TOOL_CALLS=12`, `AGENT_MAX_RETRIES=2` prevent runaway loops.
- **Tenant Safety:** Intermediate results are strictly scoped by `case_id` in MySQL; never cache sensitive evidence across organizations.
