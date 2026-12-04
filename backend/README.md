# ResolveIQ Backend

Node.js + Express + MySQL 8 backend API and AI Agent Foundation.

## Gemini AI Configuration (Backend-Only)

Configure these variables in the root `.env` (or `backend/.env`):

```env
GEMINI_API_KEY=your_server_side_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
AGENT_MAX_STEPS=8
AGENT_MAX_TOOL_CALLS=12
AGENT_TIMEOUT_MS=30000
AGENT_MAX_OUTPUT_TOKENS=2048
AGENT_MAX_RETRIES=2
```

Never expose `GEMINI_API_KEY` in `frontend/`.

## Running Tests

- **Mocked test suite (default, no paid API calls):**
  ```bash
  npm test
  ```
- **Optional live Gemini integration test:**
  ```bash
  # PowerShell
  $env:RUN_LIVE_GEMINI_TEST='true'; node --test tests/gemini.live.test.js
  ```

## Agent Infrastructure Endpoints

- `POST /api/agents/runs` — Execute a registered specialist agent (`intake_triage`, `evidence_investigator`, `root_cause_planner`, `execution_compliance`).
- `GET /api/agents/runs` — List runs scoped by case permissions.
- `GET /api/agents/runs/:id` — Get run details including token usage and estimated cost.
- `GET /api/agents/runs/:id/logs` — Get chronological `agent_logs`.
- `POST /api/agents/runs/:id/cancel` — Cancel an active run.
