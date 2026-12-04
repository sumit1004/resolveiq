# ResolveIQ — SaaS Entitlements & Plans

> **Pricing Disclaimer:** All INR/month figures below are **unvalidated pricing hypotheses** for pilot validation, not final commercial pricing.

| Plan Tier | Monthly Price Hypothesis | Active Users | Monthly Cases | Monthly AI Runs | Storage (MB) | Monthly Exports | Retention (Days) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Starter** | ₹1,999 | 5 | 15 | 60 | 500 | 30 | 180 |
| **Growth** | ₹5,999 | 15 | 75 | 300 | 2,048 | 200 | 365 |
| **Professional** | ₹12,999 | 50 | 300 | 1,500 | 10,240 | 1,000 | 1,095 |
| **Enterprise** | Custom | Unlimited | Unlimited | Unlimited | Unlimited | Unlimited | 2,555 |

- Enforced server-side by `entitlementService.assertEntitlement()` (`403 PLAN_LIMIT_EXCEEDED`).
