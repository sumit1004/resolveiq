# ResolveIQ — Phase 4A Release Gate Checklist

## Hard Release Blockers
Release is **BLOCKED** if any of the following fail:
- Live Gemini smoke test has not passed in a network-enabled environment.
- Required environment variables are missing or production secrets are placeholders/insecure.
- Authentication or CSRF tests fail.
- Database migrations fail.
- Upload security tests fail.
- Critical workflow regression tests fail.
- Backup restoration has not been verified.
- Production health endpoints fail or leak secrets.

---

## Readiness Tiers & Current Status

### 1. Local Development Ready — **PASS**
- Deterministic backend test suite passes (`RUN_LIVE_GEMINI_TEST=false npm test`).
- Frontend dev & production build (`npm run build`) pass.
- Local MySQL 8 migrations `001`–`012` applied (`35` tables).

### 2. Staging Ready — **PASS**
- Production env validation (`validateEnv`) rejects missing/insecure production config.
- `Secure`, `HttpOnly`, `SameSite=lax` cookies, strict CORS allowlist, CSRF enforcement, rate limiters, and request timeouts implemented and tested.
- Health liveness (`/api/health/live`) and readiness (`/api/health/ready`) endpoints implemented without credential/path leakage.
- Live Gemini smoke test (`RUN_LIVE_GEMINI_TEST=true node --test tests/gemini.live.test.js`) **PASSED** against `gemini-3.5-flash-lite` (`latencyMs: 3728`, `inputTokens: 188`, `outputTokens: 450`).
- MySQL backup (`mysqldump`) and restore into `resolveiq_restore_test` **VERIFIED** (`35` tables, `12` migrations).
- Staging deployment runbook (`docs/STAGING_DEPLOYMENT_RUNBOOK.md`) ready.

### 3. Controlled Production Release Ready — **CONDITIONAL**
- Ready for controlled single-instance production deployment **only after** completing all 20 steps of `docs/STAGING_DEPLOYMENT_RUNBOOK.md` on the target staging host with HTTPS TLS termination, production secrets, and off-host encrypted backups configured.

### 4. Full Production Readiness (Multi-Instance / Enterprise Scale) — **NOT READY (Out of Phase 4A Scope)**
- Current rate limiting (`express-rate-limit` in-memory store) and local disk uploads (`STORAGE_PATH`) are single-instance only. Multi-instance horizontal scaling requires shared Redis rate-limiting/session storage, S3/GCS object storage, external OCR for scanned PDFs, and external error/APM monitoring.
