# ResolveIQ — Staging Deployment Runbook

> **Target Architecture:** Single-instance Linux VM (or PaaS) + Nginx TLS reverse proxy serving static `frontend/dist/` + Node.js backend (`backend/src/server.js` under systemd/PM2) + Managed MySQL 8.0+ + persistent `STORAGE_PATH` outside the web root.

## 20-Step Staging Release & Verification Procedure

1. **Provision Staging Environment:** Provision Ubuntu LTS VM (Node.js 20+, Nginx, systemd/PM2) and persistent storage directory `/var/lib/resolveiq/storage` (`chmod 750`).
2. **Configure Secrets:** Copy `.env.example` to `.env` (outside web root, `chmod 600`). Set `NODE_ENV=production`, HTTPS `PUBLIC_APP_URL` and `FRONTEND_URL`, `ALLOWED_ORIGINS`, strong `DB_PASSWORD`, >= 32-char random `SESSION_SECRET`, valid `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and `STORAGE_PATH=/var/lib/resolveiq/storage`.
3. **Provision Dedicated Staging Database:** Create MySQL 8 database `resolveiq_staging` (`utf8mb4_unicode_ci`) and a least-privilege application DB user.
4. **Apply Migrations:** Run `cd backend && npm ci --omit=dev && npm run db:check && npm run db:migrate` (and `npm run db:seed` for synthetic staging demo accounts only).
5. **Build Frontend:** Run `cd frontend && npm ci && npm run build`, then configure Nginx to serve `frontend/dist/` over HTTPS (TLS 1.2+) and proxy `/api/*` to `http://127.0.0.1:5000`.
6. **Start Backend:** Start `node backend/src/server.js` via systemd/PM2 with automatic restart on failure.
7. **Verify Health Endpoints:** Check `GET /api/health/live` (`200`), `GET /api/health/ready` (`200`, `database.status: "connected"`, `aiProvider.configured: true`), and confirm zero secrets/paths in JSON output.
8. **Verify Login and Logout:** Sign in as `quality@resolveiq.demo`, confirm `HttpOnly` + `Secure` cookies, then sign out and confirm session invalidation.
9. **Verify CSRF:** Confirm state-changing `POST` without `X-CSRF-Token` returns `403 CSRF_MISSING`, invalid token returns `403 CSRF_INVALID`, and valid token succeeds.
10. **Verify Upload and Download:** Upload synthetic `demo-data/complaint.pdf`, `demo-data/inspection.csv`, and `demo-data/production.csv`; confirm download works for authorized users and fails with `401`/`403` for unauthorized users.
11. **Run AI Triage:** Trigger Intake & Triage on the staging test case and verify structured output + `agent_runs` persistence.
12. **Run Evidence Investigation:** Trigger Evidence Investigation and verify grounded citations.
13. **Run RCA and Validation:** Generate Five Whys + 6M Fishbone RCA, run RCA Validation, and submit Human Review (`approved`) as Quality Manager.
14. **Generate CAPA:** Generate draft CAPA action plan (`draft` status, no auto-approval).
15. **Test Approval:** Submit action plan and approve as authorized reviewer (`admin` or second `quality_manager`).
16. **Test Execution and Verification:** Assign action owner, start work, log progress, upload completion evidence, request verification, and verify as Quality Manager.
17. **Generate 8D Report:** Open `/reports/:caseId` and verify D0–D8 completeness.
18. **Test Closure Gates:** Verify case cannot close before required actions are verified, then close case cleanly.
19. **Review Logs:** Inspect structured JSON logs for `requestId`, `severity`, `route`, `statusCode`, `durationMs`, and confirm zero API keys, passwords, cookies, or document contents appear.
20. **Run Backup and Restore Verification:** Execute `mysqldump` on `resolveiq_staging` and restore into `resolveiq_restore_test` per `DATABASE_BACKUP_RESTORE.md`.
