# ResolveIQ — Phase 4A Deployment Audit

## 1. Current Architecture

ResolveIQ is a single-repository modular monolith:
- **Frontend (`frontend/`):** React 18 + Vite 6 + React Router 7 + standard CSS. Builds to static assets (`frontend/dist/`). In development, Vite proxies `/api` to `http://localhost:5000`.
- **Backend (`backend/`):** Node.js (ES modules) + Express 4 (`backend/src/app.js`, `backend/src/server.js`). Exposes `/api/*` routes, Cookie-based sessions (`resolveiq_session`, `resolveiq_csrf`), `helmet`, `cors`, `express-rate-limit`, `multer` memory-buffered uploads, and Zod request/AI-output validation.
- **Database (`database/`):** MySQL 8+ (`mysql2/promise` pool), 12 versioned SQL migrations (`001`–`012`, 35 InnoDB tables, 102 FKs, 125 indexes) managed by `database/migrate.js` with SHA-256 checksum verification.
- **AI Runtime (`backend/src/agents/`):** Centralized `@google/genai` provider (`geminiProvider.js`) with Zod structured output enforcement, retry/timeout handling, token/cost estimation (`pricing.js`), and deterministic tool allowlists.
- **File Storage:** Local filesystem (`STORAGE_PATH`, default `./storage`) using UUID filenames outside the frontend public root.

---

## 2. Current Deployment Blockers

1. **Live Gemini Provider Verification Gap:** Outbound HTTPS to Google Gemini was blocked in the sandbox during Phase 3F (`RUN_LIVE_GEMINI_TEST=true` has not yet passed in a networked environment).
2. **Production Environment Validation Gap:** `backend/src/config/env.js` currently accepts placeholder secrets (`replace_with...`), weak 16-character `SESSION_SECRET`, HTTP `FRONTEND_URL`, and empty `GEMINI_API_KEY` even when `NODE_ENV=production`.
3. **`.env.example` Drift:** `.env.example` still lists `GEMINI_MODEL=gemini-2.5-flash` instead of `gemini-3.5-flash-lite`, and omits `PUBLIC_APP_URL`, `ALLOWED_ORIGINS`, `LOG_LEVEL`, and DB/request timeout variables.
4. **Backup & Restore Operational Verification:** `mysqldump` backup and restore-to-separate-DB procedures were not yet documented or exercised in a test database.

---

## 3. Missing Production Safeguards

1. **Granular Rate Limiting:** Only `/api` global (300/15m) and `/api/auth/login` (10/15m) rate limiters exist; AI agent workflows, file uploads, and expensive operations (extraction, 8D report) lack dedicated rate limiters.
2. **Health Liveness vs Readiness Split:** Only `GET /api/health` exists; container/process orchestrators need separate `/api/health/live` and `/api/health/ready` endpoints reporting DB and AI provider configuration status safely.
3. **CORS Origin Rejection:** Single-origin `cors({ origin: env.FRONTEND_URL })` does not support explicit multi-origin allowlists or explicit rejection logging for untrusted `Origin` headers.
4. **HTTP & DB Timeouts:** `server.js` does not configure `server.requestTimeout` / `headersTimeout`, and `database.js` pool does not set `connectTimeout`.
5. **Structured Log Correlation:** `requestLogger.js` lacks `severity`, `route`, safe `userId`/`caseId`, and `errorClass`.

---

## 4. Security Risks

- **Default/Weak Secrets in Production:** Without startup enforcement in `NODE_ENV=production`, a misconfigured deployment could boot with a placeholder `SESSION_SECRET` or `DB_PASSWORD`.
- **Same-Instance Rate Limiter & Local Storage:** In-process `express-rate-limit` and local disk `STORAGE_PATH` assume a single backend instance with persistent disk; horizontal scaling without shared Redis/S3 would split rate-limit counters and uploaded files.
- **Scanned PDFs:** Image-only PDFs without embedded text are flagged `requires_manual_review` (no external OCR).

---

## 5. Hosting Compatibility & Recommended Deployment Architecture

### Evaluated Options
- **Serverless (Vercel/Netlify Functions):** *Incompatible* as-is because ResolveIQ uses stateful `mysql2` connection pooling, long-running AI agent orchestrations (`30s`+), and local filesystem `STORAGE_PATH` persistence.
- **Multi-Node Kubernetes:** *Over-engineered* for current single-instance architecture (requires Redis session/rate-limit store and S3/GCS object storage first).
- **Single-VM / Managed PaaS Monolith (Recommended):** *Best fit.* Run on a single Linux VM (e.g., Ubuntu LTS + Nginx reverse proxy + systemd/PM2) or a single-instance PaaS with attached persistent volume and managed MySQL 8:
  - **Nginx / Reverse Proxy (HTTPS TLS 1.2+):** Terminates TLS, serves static `frontend/dist/` assets, and proxies `/api/*` to Node.js (`127.0.0.1:5000`) with `X-Forwarded-For` / `X-Forwarded-Proto`.
  - **Node.js Backend (`backend/src/server.js`):** Managed by `systemd` or `pm2` for automatic restart on crash.
  - **Managed MySQL 8.0+:** Dedicated database instance with automated daily backups and TLS/private networking.
  - **Persistent Disk (`STORAGE_PATH`):** Mounted outside `frontend/dist` with `0750` permissions.

---

## 6. Exact Environment Requirements

- **Runtime:** Node.js `>=20.x` (tested on `v24.15.0`), npm `>=10.x`
- **Database:** MySQL `8.0+` (InnoDB, `utf8mb4_unicode_ci`)
- **Required Production Variables:** `NODE_ENV=production`, `PORT`, `PUBLIC_APP_URL` (HTTPS), `FRONTEND_URL` (HTTPS), `ALLOWED_ORIGINS`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` (non-placeholder), `DB_NAME`, `SESSION_SECRET` (>= 32 chars, non-placeholder), `STORAGE_PATH`, `MAX_UPLOAD_MB`, `GEMINI_API_KEY` (valid non-placeholder), `GEMINI_MODEL=gemini-3.5-flash-lite`, `LOG_LEVEL`.
