# ResolveIQ — Pilot Data Protection & Customer Consent Policy

## 1. Core Principles
- **Written Pilot Consent Required:** No customer organization may be onboarded or upload files without written authorization from an authorized Customer Sponsor.
- **Customer Data Ownership:** The pilot customer retains 100% ownership and intellectual property rights over all uploaded complaint documents, inspection sheets, drawings, and generated 8D/CAPA outputs.
- **Purpose Limitation:** Pilot data is used solely to operate the pilot for that customer and evaluate product usability. **Customer production data must never be used in development, automated tests, or public demo environments.**
- **Data Minimization:** Store only business work emails, names, and role assignments required for RBAC. Do not store unnecessary personal information (e.g., personal phone numbers, Aadhaar/PAN, or operator personal IDs).

---

## 2. AI Provider Disclosure & Data Transfer
- **AI Processing Disclosure:** ResolveIQ uses Google Gemini (`gemini-3.5-flash-lite` via `@google/genai`) on the backend to analyze extracted complaint and inspection text.
- **Mandatory Pre-Upload Verification:** Never upload real customer documents to Gemini without verifying:
  1. Applicable Google Gemini API paid-tier data-handling terms (zero training on customer prompts/responses).
  2. Backend environment configuration (`GEMINI_API_KEY` on paid tier, TLS in transit).
  3. Explicit written customer authorization.
- **Sanitized-Data Pilot Option (Recommended Default):** Customers may mask part numbers, OEM customer names, supplier names, and proprietary drawing tolerances (or use synthetic/anonymized batch records) for the entire 2–4 week pilot.

---

## 3. Access, Retention, Deletion & Incident Reporting
- **Access Restrictions:** Isolated pilot environment with HTTPS TLS, `HttpOnly` + `Secure` cookies, CSRF protection, and role-based access (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`). Uploaded files are stored under UUID names outside the public web root.
- **Confidentiality:** All pilot documents and discovery notes are treated as confidential customer information.
- **Retention & Deletion:** Within **14 days** of pilot completion or termination, upon customer request (or default exit), export customer 8D/CAPA records and permanently delete all database rows (`cases`, `evidence_files`, `agent_runs`, `eight_d_reports`) and stored files from `STORAGE_PATH` and backups per retention schedule.
- **Incident Reporting:** Any suspected unauthorized access, accidental cross-tenant exposure, or data leak must be escalated immediately and reported to the Customer Sponsor within **24 hours** of confirmation, alongside containment and remediation steps.
