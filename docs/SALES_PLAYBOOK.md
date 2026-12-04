# ResolveIQ — Sales Playbook & Qualification

## 1. Qualification Model (Prioritize High-Pain SMEs)
Score each prospect 0–2 on: **Complaint Frequency** (>= 5/month), **Manual 8D/CAPA Pain**, **Decision-Maker Access**, **Audit/Customer Urgency**, and **Pilot Data Readiness** (sanitized or live). Do not pursue low-pain prospects (< 5/10).

## 2. Eleven-Stage Sales Pipeline

| Stage | Entry Condition | Required Info | Next Action | Exit Condition | Conversion Metric |
|---|---|---|---|---|---|
| **1. Prospect Identified** | Matches SME ICP | Company, public contact, pain hypothesis | Send personalized outreach | Outreach sent | Prospects/week |
| **2. Initial Outreach** | Logged in `prospect_pipeline_template.csv` | Channel & date | Follow up Day 3 & Day 7 | Reply received | Reply rate % |
| **3. Discovery Call** | Prospect agrees to 15-min chat | Current 8D time, tools, bottlenecks | Run `CUSTOMER_DISCOVERY_PLAYBOOK.md` | Pain & urgency confirmed | Discovery-to-qualified % |
| **4. Qualified Opportunity** | Recurring complaints + QM/Sponsor interest | Stakeholder map & complaint volume | Schedule 5-min MB-204 demo | Demo booked | Qualified count |
| **5. Product Demo** | Demo scheduled | Relevant part/defect context | Run `DEMO_STORYBOARD.md` | Interest in pilot | Demo-to-pilot % |
| **6. Pilot Proposal** | Demo well received | Pilot scope (1–2 cases, 2–4 wks) | Share `DESIGN_PARTNER_PILOT_PROGRAM.md` & `PILOT_DATA_PROTECTION.md` | Written consent signed | Proposals sent |
| **7. Pilot Onboarding** | Consent signed | Users, roles, sanitized/live mode | Complete `PILOT_ONBOARDING_CHECKLIST.md` | First case created | Active pilots |
| **8. Pilot Review** | Case(s) processed | Weekly review notes & metrics | Run Week 4 Outcome Review | Sponsor conversion decision | Pilot completion % |
| **9. Commercial Proposal** | Pilot value demonstrated | Selected tier (`Starter`/`Growth`/`Pro`) | Share subscription terms & invoice/checkout | Commercial agreement | Proposals accepted |
| **10. Paid Conversion** | Payment / PO verified | Active subscription in `organization_subscriptions` | Transition to `CUSTOMER_SUCCESS_PLAYBOOK.md` | First paid month active | Paid customers & MRR |
| **11. Renewal & Expansion** | Month 1+ active usage | Monthly usage & closed cases | Quarterly value review | Renewal / plant expansion | Net retention |
