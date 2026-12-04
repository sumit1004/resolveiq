# ResolveIQ — Billing & Payment Integration

- **Evaluated Provider:** Razorpay (standard Indian INR subscription billing).
- **Current Status:** **Billing abstraction + HMAC-SHA256 webhook verification implemented and tested with mocks; live Razorpay payment verification is PENDING** (no live `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` provisioned in this environment).
- **Security Controls (`backend/src/services/billingService.js`):**
  - Never trusts frontend payment confirmation alone.
  - Never stores card details.
  - Verifies `x-razorpay-signature` via `crypto.timingSafeEqual` (`401 INVALID_WEBHOOK_SIGNATURE`).
  - Processes `billing_events` idempotently by `provider_event_id`.
  - Supports `trialing`, `active`, `past_due`, `grace_period`, and `cancelled` (`cancel_at_period_end`) states.
