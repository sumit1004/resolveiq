# ResolveIQ V2 — Known Limitations & Boundaries

## Honest Scope & Unwired External Channels

1. **Inbound Email Parsing & WhatsApp Delivery Not Wired**
   - Outbound transactional email delivery is configured via **Resend** (`RESEND_API_KEY`, `EMAIL_FROM` in `backend/src/services/emailService.js`) for portal complaint confirmations and notification alerts.
   - Automated inbound email parsing (IMAP/SMTP webhooks) and WhatsApp notification delivery remain unwired in this release.
2. **Live Gemini Execution Depends on Outbound Network & API Key**
   - In offline or network-restricted environments (or when `RUN_LIVE_GEMINI_TEST=false`), live Gemini API calls are not executed in automated tests; deterministic/mocked or fallback paths are used for test verification.
3. **Public Portal Assumes Organization Slug**
   - Customers access the public complaint portal via `/portal/:orgSlug` and track status via `/portal/status/:token`. Organizations must have a valid `slug` configured.
4. **Legacy Routes Preserved**
   - Existing pre-V2 routes remain mounted in `frontend/src/routes/AppRoutes.jsx` for backward compatibility, even though the primary V2 sidebar highlights `Inbox`, `My Work`, `All Cases`, and `Settings & Admin`.
5. **Local MySQL 8 Authentication Note**
   - `backend/src/config/database.js` includes a local non-production `allowPublicKeyRetrieval` setting for `localhost`/`127.0.0.1` MySQL 8 connections without TLS; production deployments should use TLS (`ssl` option).
