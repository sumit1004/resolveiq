# ResolveIQ V2 — Known Limitations & Boundaries

## Honest Scope & Unwired External Channels

1. **External Email & WhatsApp Delivery Not Wired**
   - While `intake_source` supports values such as `internal_email` and `internal_phone`, automated inbound email parsing (IMAP/SMTP webhooks) and outbound email/WhatsApp notification delivery are **not** wired in this release. Notifications are delivered in-app via `/api/notifications` and `/inbox`.
2. **Live Gemini Execution Depends on Outbound Network & API Key**
   - In offline or network-restricted environments (or when `RUN_LIVE_GEMINI_TEST=false`), live Gemini API calls are not executed in automated tests; deterministic/mocked or fallback paths are used for test verification.
3. **Public Portal Assumes Organization Slug**
   - Customers access the public complaint portal via `/portal/:orgSlug` and track status via `/portal/status/:token`. Organizations must have a valid `slug` configured.
4. **Legacy Routes Preserved**
   - Existing pre-V2 routes remain mounted in `frontend/src/routes/AppRoutes.jsx` for backward compatibility, even though the primary V2 sidebar highlights `Inbox`, `My Work`, `All Cases`, and `Settings & Admin`.
5. **Local MySQL 8 Authentication Note**
   - `backend/src/config/database.js` includes a local non-production `allowPublicKeyRetrieval` setting for `localhost`/`127.0.0.1` MySQL 8 connections without TLS; production deployments should use TLS (`ssl` option).
