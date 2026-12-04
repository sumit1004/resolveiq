# ResolveIQ — Pricing Strategy & Unit Economics

> **Disclaimer:** All plan prices and hosting/token unit economics below are **unvalidated hypotheses and estimates**—not live measured billing or validated willingness to pay.

## 1. Initial Pricing Hypotheses (INR / Month)

| Plan | Monthly Hypothesis | Active Users | Monthly Cases | Monthly AI Runs | Storage | Support |
|---|---:|---:|---:|---:|---:|---|
| **Starter** | ₹1,999 | 5 | 15 | 60 | 500 MB | Email / async |
| **Growth** | ₹5,999 | 15 | 75 | 300 | 2 GB | Priority IST support |
| **Professional** | ₹12,999 | 50 | 300 | 1,500 | 10 GB | Dedicated onboarding + review |
| **Enterprise** | Custom | Custom | Custom | Custom | Custom | Custom SLA |

## 2. Estimated Unit Economics (Not Actual Live Billing)
- **Estimated AI Token Cost (`gemini-3.5-flash-lite`):** `$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens (`src/config/pricing.js`).
  - Live smoke test measured `188` input + `450` output tokens for minimal schema check; a full Phase 2C–3C multi-step case is estimated at **~\$0.02–\$0.04 USD (~₹2–₹4 INR)** per case, or ~₹60–₹300/month on Starter/Growth limits—leaving healthy theoretical gross margin **if** strict `monthlyAiRuns` caps are enforced (never promise unlimited AI).
- **Estimated Single-VM + Managed MySQL Hosting:** ~₹3,000–₹7,000/month shared across early tenant organizations once multi-tenant isolation is deployed.
- **Onboarding Effort:** High-touch founder onboarding (~2–3 hours per plant) makes Starter (`₹1,999`) a low-barrier entry wedge, while Growth (`₹5,999`) is the target sustainable SME tier.

## 3. Pilot Pricing Recommendation
- **First 3 Design Partners:** **Free (`₹0`) for 2–4 weeks** *only* with explicit Sponsor commitment (named Operator + QM, weekly 30-min review, baseline metric sharing). Avoid indefinite free tiers; require paid conversion decision at Week 4.
