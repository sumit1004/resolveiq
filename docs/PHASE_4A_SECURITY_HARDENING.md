# ResolveIQ — Phase 4A Security Hardening

## 1. Authentication & Cookie Security
- **Session Cookies (`backend/src/utils/cookies.js`):**
  - `resolveiq_session`: `HttpOnly: true`, `SameSite: 'lax'`, `Secure: true` when `NODE_ENV === 'production'`, 8-hour TTL (`SESSION_TTL_MS`).
  - `resolveiq_csrf`: `HttpOnly: false` (readable by frontend client for `X-CSRF-Token`), `SameSite: 'lax'`, `Secure: true` in production.
  - Session tokens are SHA-256 hashed (`hashToken`) before storage in `user_sessions`; logout invalidates the server-side session and clears both cookies.
- **No Sensitive Auth Data in Browser Storage:** Session authentication relies exclusively on `HttpOnly` cookies; `localStorage`/`sessionStorage` is not used for session tokens.

## 2. CSRF & CORS
- **CSRF (`backend/src/middleware/csrf.js`):** All state-changing authenticated requests (`POST`, `PUT`, `PATCH`, `DELETE`) require `X-CSRF-Token` matching the session's `csrf_token_hash` via `crypto.timingSafeEqual`. Missing tokens return `403 CSRF_MISSING`; invalid tokens return `403 CSRF_INVALID`.
- **CORS (`backend/src/app.js`):** Explicit trusted origin allowlist (`ALLOWED_ORIGINS_LIST` built from `FRONTEND_URL`, `PUBLIC_APP_URL`, and `ALLOWED_ORIGINS`) with `credentials: true`. Unrecognized `Origin` headers are rejected with `403 CORS_ORIGIN_DENIED`.

## 3. HTTP Security & Rate Limiting
- **Headers & Body Limits:** `helmet()` enabled; JSON/URL-encoded body limit capped at `1mb`.
- **Request Timeouts:** `res.setTimeout(env.REQUEST_TIMEOUT_MS)` (`504 REQUEST_TIMEOUT`) and HTTP server `requestTimeout` / `headersTimeout` configured in `server.js`.
- **Error Sanitization:** `errorHandler.js` never returns stack traces or raw internal error messages to clients in production.
- **In-Process Rate Limiting (`backend/src/middleware/rateLimiters.js`):**
  - Global `/api`: 300 req / 15 min
  - Login (`/api/auth/login`): 10 req / 15 min (`LOGIN_RATE_LIMIT_EXCEEDED`)
  - Auth-sensitive (`/api/auth`): 30 req / 15 min (`AUTH_RATE_LIMIT_EXCEEDED`)
  - AI workflows (`/api/agents`, triage, investigate, RCA, action-plans): 40 req / 15 min (`AI_WORKFLOW_RATE_LIMIT_EXCEEDED`)
  - File uploads (`/api/cases/:id/evidence`): 60 req / 15 min (`UPLOAD_RATE_LIMIT_EXCEEDED`)
  - Expensive operations (`/api/evidence/:id/process`, `/api/cases/:id/8d-report`): 60 req / 15 min (`OPERATION_RATE_LIMIT_EXCEEDED`)
  - *Single-Instance Limitation:* In-process rate-limit counters are not shared across multiple Node processes; multi-instance scaling would require a Redis store.

## 4. File Upload & AI Security
- **Uploads (`upload.js`, `evidenceService.js`):** Validated by extension (`.pdf`, `.csv`), MIME type, magic-byte/binary signature, `MAX_UPLOAD_MB`, and SHA-256 hash; stored outside the frontend public root under `STORAGE_PATH/cases/<caseId>/<uuid>.<ext>`; `stored_filename` and `storage_path` are stripped from API responses; no execution as code (`Content-Disposition: attachment` on download). Scanned image-only PDFs are flagged `requires_manual_review` (no external OCR).
- **AI Security (`geminiProvider.js`, `toolRegistry.js`):** All AI calls route through `geminiProvider.js` with Zod schema validation, tool allowlists (no arbitrary SQL/shell/network tools), untrusted-document prompt framing, sanitized diagnostic logs (redacting `AIza...` and `?key=`), and mandatory human approval/verification gates.
