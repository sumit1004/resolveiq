# ResolveIQ — Pilot Support Playbook

## 1. Lightweight Support Channel
- Use a single shared communication channel (dedicated WhatsApp/Slack group + support email) with a structured issue log in markdown/spreadsheet — no heavy ticketing system required during the 2–4 week pilot.

## 2. Issue Severity & Response Expectations

| Severity | Definition | Initial Response Target | Resolution / Workaround Target |
|---|---|---|---|
| **P1 — Critical / Security** | Service down, login failure, suspected data exposure, or blocker preventing active pilot case work | Within **2 hours** (business hours IST) | Immediate mitigation or workaround same day |
| **P2 — Workflow Blocker** | AI stage fails repeatedly, upload parsing error, or approval gate bug blocking a case | Within **4 business hours** | Fix or manual workaround within **24 hours** |
| **P3 — Usability / Minor Bug** | UI layout confusion, minor copy issue, non-blocking validation quirk | Within **1 business day** | Prioritized in weekly review |
| **P4 — Feature Request** | New export template, ERP integration, or custom field | Acknowledge in **1 business day** | Triaged using Feedback Classification Rules |

## 3. Escalation & Feedback Triage
- **Escalation:** P1/Security issues escalate immediately to the Engineering Lead and Customer Sponsor (within 24 hours for any confirmed security/data incident).
- **Feedback Classification (Product Change Gate):**
  - `Critical bug` / `Security issue` → Fix immediately.
  - `Workflow blocker` / `Usability improvement` → Fix if validated across users without breaking core architecture.
  - `Customer-specific request` → Make configurable or isolate; never hardcode one-off customer rules into core.
  - `Future roadmap` / `Not worth building` → Log and defer.

## 4. Pilot Exit Procedure
1. Conduct final Week 4 Outcome & Metrics Review (`PILOT_WEEKLY_REVIEW_TEMPLATE.md`).
2. Present commercial conversion options (`PILOT_COMMERCIAL_TERMS_DRAFT.md`).
3. If not converting: export customer 8D/CAPA data, revoke pilot user access, delete pilot DB rows and `STORAGE_PATH` files within 14 days, and confirm deletion in writing.
