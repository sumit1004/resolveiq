# ResolveIQ Pre-Development Pack

This pack consolidates the current ResolveIQ product blueprint and the ten pre-development deliverables. Treat it as the implementation baseline, not as proof of market validation.

## Contents
- `docs/01_PRODUCT_REQUIREMENTS.md` — product scope, users, journeys, requirements and acceptance.
- `docs/02_UI_UX_SPECIFICATION.md` — page layouts, components, design tokens and states.
- `docs/03_SYSTEM_ARCHITECTURE.md` — modular monolith, orchestrator, data flow and stack.
- `docs/04_DATABASE_DESIGN.md` — ER model, tables, state vocabularies and integrity rules.
- `docs/05_API_SPECIFICATION.md` — REST contracts, permissions and errors.
- `docs/06_AGENT_ARCHITECTURE.md` — specialist roles, state machine, approvals and adaptation.
- `docs/07_AI_PROMPTS_AND_TOOLS.md` — global/specialist prompts, JSON contract and tool registry.
- `docs/08_TESTING_STRATEGY.md` — synthetic demo data, test cases and 3-minute demo.
- `docs/09_SECURITY_PLAN.md` — security, AI safety and reliability.
- `docs/10_DEVELOPMENT_ROADMAP.md` — 12-hour sprint, tickets and post-hackathon roadmap.
- `database/schema.sql`, `database/seed.sql`.
- `demo-data/` — synthetic complaint/evidence fixtures.

## Setup notes
1. Create an empty MySQL database.
2. Apply `database/schema.sql`.
3. Generate a bcrypt hash for a demo password and replace placeholders in `seed.sql`.
4. Apply `database/seed.sql`.
5. Copy `.env.example` into backend `.env` and supply secrets locally.
6. Keep uploaded files outside the public directory and exclude storage from Git.

## Important constraints
- React + Vite + standard CSS; no Tailwind.
- Node.js + Express + MySQL.
- Gemini key remains server-side.
- One central orchestrator; four logical specialists; no microservices.
- Model tools are narrow backend functions, never arbitrary SQL/shell/network.
- Human approval is mandatory for root-cause acceptance, real-world containment, action execution and final report approval.
- MB-204 records are synthetic. Do not present them as real customer data.
- Pricing and market gap are hypotheses to validate.

## Source baseline
Built from the ResolveIQ Complete Product & Hackathon Blueprint (27-page source document) and the subsequent pre-development checklist. Any change to scope, data model or safety boundary should be reflected in these docs before implementation.
