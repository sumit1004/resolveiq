# ResolveIQ — Known Limitations

1. **Sandbox Network Restriction for Live Gemini Calls:**
   - The deterministic test suite (`RUN_LIVE_GEMINI_TEST=false npm test`) mocks Gemini responses. Live Gemini API integration (`gemini.live.test.js` with `RUN_LIVE_GEMINI_TEST=true`) requires outbound internet access and a valid paid/enabled `GEMINI_API_KEY` outside a network-restricted sandbox.
2. **Scanned / Image-Only PDFs:**
   - Deterministic PDF extraction handles text-based PDFs. Scanned image-only PDFs without embedded text are flagged as `requires_manual_review` rather than running external OCR.
3. **No External Notification or ERP Integrations:**
   - Notifications, action assignments, and 8D reports are persisted internally in MySQL and surfaced in the UI; external email/Slack webhooks, ERP/MES sync, and background cron reminders are not wired.
4. **Estimated AI Cost Tracking:**
   - Token usage and USD cost figures (`src/config/pricing.js`) are estimates based on configured per-1M-token rates (`gemini-3.5-flash-lite`: `$0.30` input / `$2.50` output), not reconciled against live Google Cloud billing APIs.
5. **Single-Region Modular Monolith:**
   - File uploads use local disk storage (`backend/uploads` / configured storage root) rather than distributed object storage (S3/GCS).
