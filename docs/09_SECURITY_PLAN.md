# ResolveIQ — Security, Safety & Reliability Plan

## 1. Threat model
Protect supplier/customer production information, complaint attachments, credentials, approval integrity and audit records. Main threats: unauthorized case access, malicious uploads, prompt injection in documents, SQL injection, file path traversal, leaked API keys, agent overreach, forged approvals and accidental exposure through logs.

## 2. Authentication and authorization
- Hash passwords using bcrypt/argon2; never store plaintext.
- Use short-lived access tokens or secure httpOnly cookies; configure SameSite/Secure in deployment.
- Validate user active state and role on every protected route.
- Scope all database queries to authorized workspace/case.
- Use least privilege; production/inspection roles see assigned work only.
- Agent is a constrained service actor; it does not inherit reviewer permissions.
- Demo credentials must be disposable and never committed.

## 3. File security
- Allow only PDF and CSV for MVP.
- Validate extension, MIME and file signature; do not trust browser-provided MIME.
- Limit size (initial configurable cap 10 MB).
- Generate server-side UUID filenames; preserve original name only as metadata.
- Store outside public web root; download through authorization endpoint.
- Prevent path traversal and executable content.
- Consider malware scanning before production.
- Scanned PDFs are marked needs-OCR; never silently accept empty extraction as valid evidence.

## 4. AI-specific controls
- Treat all uploaded document text as untrusted data, not instructions.
- System prompts and tool definitions are server-controlled.
- Model receives only relevant snippets and minimum necessary case data.
- Tool allowlist; strict argument schemas; role/state checks before execution.
- No arbitrary SQL, shell, browser, filesystem or network tools.
- No self-approval; no external send; no physical operations.
- Validate model JSON; bounded steps/retries/timeouts.
- Source citation required for material factual claims.
- Model confidence is not a verification state.

## 5. Approval and audit integrity
- Approvals are append-only with reviewer, decision, timestamp and comments.
- State transition and approval insert occur in one DB transaction.
- Proposed, approved, in-progress, submitted, verified and rejected remain distinct.
- Report versions are immutable.
- Log tool execution and state transitions; redact secrets and unnecessary personal data.
- Agent logs are not editable through normal UI.

## 6. Secrets and configuration
- Keep Gemini API key, DB password and JWT secret in environment variables.
- Commit `.env.example`, never `.env`.
- Rotate leaked keys immediately.
- Separate development and production credentials.
- Restrict database user privileges.
- Use TLS for deployed frontend/API/database connections where supported.

## 7. Reliability controls
- Request validation and centralized error handler.
- Parameterized SQL.
- DB transactions for critical changes.
- Idempotency keys for run start and approval.
- Bounded retries with backoff.
- Per-run timeout and max step count.
- Parser failure states; no false success.
- Health endpoint without sensitive configuration.
- Backups and restore test before production pilot.

## 8. Privacy and production readiness
Before real factory data: define workspace isolation, data processing terms, retention/deletion, backup retention, incident response, encryption, access logging, customer export and deletion, vendor/API data handling and any customer contractual/security requirements. Do not upload confidential factory data to third-party AI without customer authorization and appropriate terms.

## 9. Security acceptance checklist
- [ ] No secrets in repository or frontend bundle.
- [ ] Passwords hashed.
- [ ] Protected endpoints enforce auth and role.
- [ ] Case queries enforce ownership/workspace scope.
- [ ] Upload validation and private storage implemented.
- [ ] SQL is parameterized.
- [ ] AI tools allowlisted and schema-validated.
- [ ] Agent cannot approve/reject/close or send messages.
- [ ] Audit and approval history immutable through UI.
- [ ] Prompt injection tests pass.
- [ ] Error messages do not expose stack traces/secrets.
- [ ] Demo data clearly synthetic.
