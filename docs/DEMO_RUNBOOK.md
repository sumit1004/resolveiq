# ResolveIQ — Phase 3 Demo Runbook (MB-204)

This runbook provides a repeatable end-to-end demonstration of ResolveIQ using the **MB-204** supplier quality recovery scenario (`Part: MB-204`, `Batch: B-204`, `Spec: 10.00mm ±0.10mm`).

## Prerequisites

- MySQL 8 running with migrations `001`–`012` applied (`cd backend && npm run migrate`).
- Backend running (`cd backend && npm run dev`).
- Frontend running (`cd frontend && npm run dev`).
- Demo accounts seeded (Quality Manager, Quality Engineer, Supplier Engineer, Admin).

---

## 13-Step Walkthrough

### Step 1 — Sign In
- **User Action:** Log in as Quality Manager (`qm@resolveiq.local`).
- **Expected Screen:** Cases dashboard with active supplier quality cases.
- **System Response:** `POST /api/auth/login` issues HttpOnly auth cookie + CSRF token.

### Step 2 — Create Case MB-204
- **User Action:** Create a new case for `MB-204` (`Batch B-204`, `Spec 10.00mm ±0.10mm`, Supplier `Precision Machining Co.`).
- **Expected Screen:** Case detail view opens in `open` status.
- **System Response:** `POST /api/cases` creates case record and audit log entry.

### Step 3 — Upload Initial Evidence
- **User Action:** Upload `inspection.csv`, `complaint.txt`, and `supplier_notes.txt`.
- **Expected Screen:** Evidence list shows 3 uploaded files (`pending_extraction`).
- **System Response:** Multer validates MIME/extension/magic bytes; files stored safely under UUID filenames.

### Step 4 — Extract Evidence
- **User Action:** Trigger extraction on each uploaded file.
- **Expected Screen:** Evidence status changes to `extracted` with parsed dimension measurements (`10.24mm`, `10.28mm` out-of-spec).
- **System Response:** Deterministic parsers extract CSV rows and text chunks into `evidence_extractions`.

### Step 5 — Run Intake & Triage (Phase 2C)
- **User Action:** Click **Run Triage**.
- **Expected Screen:** Triage panel displays severity, supplier risk, and 8D recommendation.
- **Expected AI Output:** `high` severity dimensional non-conformance on `MB-204` Batch `B-204`.

### Step 6 — Run Evidence Investigation (Phase 2D)
- **User Action:** Click **Run Investigation**.
- **Expected Screen:** Investigation findings list with direct evidence citations.
- **Expected AI Output:** Findings linking `inspection.csv` out-of-spec readings and `supplier_notes.txt` tool wear/setup drift.

### Step 7 — Generate Root Cause Analysis (Phase 3A)
- **User Action:** Open RCA tab and click **Generate RCA**.
- **Expected Screen:** Five Whys chain, 6M Fishbone diagram/list, and occurrence + escape cause candidates.
- **Expected AI Output:** Occurrence cause (fixture wear / CNC offset drift) and escape cause (in-process gauge interval gap).

### Step 8 — Validate & Calibrate RCA (Phase 3B)
- **User Action:** Click **Validate RCA**, then submit **Human Review → Approve**.
- **Expected Screen:** Calibrated confidence scores, supporting/contradicting evidence badges, and `approved` human review state.
- **Expected AI Output:** Evidence-grounded validation scores; human approval unlocks action planning.

### Step 9 — Generate Action Plan (Phase 3C)
- **User Action:** Open Action Plan tab and click **Generate Action Plan**.
- **Expected Screen:** Draft action plan with containment, corrective, and preventive actions.
- **Expected AI Output:** Actions remain in `draft` status with no auto-approval.

### Step 10 — Human Governance & Approval (Phase 3D)
- **User Action:** Submit action plan for review, then approve as Quality Manager (`POST .../review` with `decision: approved`).
- **Expected Screen:** Action plan and action items transition to `approved`.
- **System Response:** Audit log records human approver, timestamp, and decision rationale.

### Step 11 — Adaptive Re-Investigation (Optional Demo Branch)
- **User Action:** Upload contradicting `calibration.pdf`, re-run Investigation & RCA Validation.
- **Expected Screen:** Existing approved action plan is automatically flagged as **stale / review required** rather than silently overwritten.

### Step 12 — Execute & Verify Actions (Phase 3E)
- **User Action:** Assign owner, start work, log progress, upload completion evidence, request verification, and verify as Quality Manager.
- **Expected Screen:** Each action moves `assigned` → `in_progress` → `pending_verification` → `verified`.
- **System Response:** Verification cannot be bypassed by non-authorized roles or self-verification where restricted.

### Step 13 — 8D Report & Case Closure
- **User Action:** Open 8D Report tab, review D1–D8 completeness, and click **Close Case**.
- **Expected Screen:** 8D summary displays complete D1–D8 sections and case status becomes `closed`.

---

## Failure Fallback (Offline / Rate-Limited Environment)

- If live Gemini API calls are unavailable (`PROVIDER_ERROR` / network restriction), run the deterministic integration test suite (`RUN_LIVE_GEMINI_TEST=false npm test`) which exercises the full 11-stage MB-204 workflow with deterministic mocked AI responses.

## Estimated AI Cost Breakdown (Not Measured Live Billing)

> Note: Cost figures below are **estimates** computed from `src/config/pricing.js` for `gemini-3.5-flash-lite` (`$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens), not live Google Cloud billing invoices.

- Typical single-case full Phase 2C–3C run (Triage + Investigation + RCA + Validation + Action Plan): ~15k–30k input tokens, ~5k–10k output tokens → estimated **~\$0.02–\$0.04 USD per case**.
