# ResolveIQ — Architecture Overview (Phase 1A)

ResolveIQ is an AI-powered Supplier Quality Recovery System built as a modular monolith. Phase 1A establishes the frontend, backend, database, and agent scaffolding without enabling live AI execution.

## 1. Frontend Architecture

- **Stack:** React 18, Vite, JavaScript (ES modules), React Router, pure standard CSS with CSS variables, and the Fetch API.
- **Structure (`frontend/src/`):**
  - `styles/`: Design tokens (`variables.css`), global typography/buttons/forms (`global.css`), and layout/component primitives (`components.css`).
  - `components/`: Reusable UI primitives (`Button`, `Input`, `Select`, `Modal`, `ToastContainer`, `LoadingState`, `EmptyState`, `ErrorState`, `PageContainer`).
  - `layouts/`: `AppShell` providing persistent sidebar navigation and top bar.
  - `pages/` & `routes/`: Route definitions (`AppRoutes.jsx`) and initial foundation views.
  - `services/`: `apiClient.js` wrapping `fetch` with timeout handling, JSON parsing, and normalized `ApiError` objects.
  - `context/` & `hooks/`: `ToastContext` and `useToast` for application-wide feedback.

## 2. Backend Architecture

- **Stack:** Node.js, Express, JavaScript (ES modules), `mysql2`, `dotenv`, `cors`, `helmet`, `express-rate-limit`, `zod`, and `bcryptjs`.
- **Entry Points:**
  - `backend/src/server.js`: Verifies environment and storage directory, checks MySQL connectivity, starts HTTP server, and handles graceful `SIGINT`/`SIGTERM` shutdown.
  - `backend/src/app.js`: Configures `helmet`, `cors`, rate limiting, `express.json`, `express.urlencoded`, request ID tracking, request logging, `/api` routes, 404 handler, and centralized error handling.
- **Layered Modules:**
  - `config/`: Environment validation (`env.js`) and MySQL connection pool (`database.js`).
  - `middleware/`: `requestId`, `requestLogger`, `validateRequest` (Zod), `notFoundHandler`, `errorHandler`.
  - `routes/` & `controllers/`: HTTP routing and request/response orchestration.
  - `services/` & `validators/`: Planned domain logic and Zod schemas.

## 3. Database Connection

- Uses `mysql2/promise` connection pooling (`connectionLimit: 10`, `utf8mb4` charset, UTC timezone).
- `checkDatabaseConnection()` executes a lightweight `ping()` and returns `{ connected: boolean }` without exposing credentials or raw stack traces.
- `closeDatabasePool()` drains active connections during graceful shutdown.

## 4. API Request Flow

1. Client sends HTTP request to `/api/*` (proxied by Vite in development).
2. `requestIdMiddleware` assigns or forwards `X-Request-Id`.
3. `requestLoggerMiddleware` records method, path, status code, and duration on response finish.
4. `helmet`, `cors`, and `express-rate-limit` enforce security and rate policies.
5. `validateRequest` (Zod) validates `params`, `query`, and `body` where configured.
6. Controller invokes service/database layer and responds via `sendSuccess` or forwards errors to `errorHandler`.

## 5. Planned Agent Architecture

Four specialist roles will be orchestrated through a bounded sequential state machine in `backend/src/agents/orchestrator.js` and `agentRunner.js`:
1. **Intake & Triage Agent**: Extracts structured fields from complaints and flags missing data.
2. **Evidence Investigator Agent**: Correlates uploaded inspection/production/calibration evidence.
3. **Root Cause & Action Planner Agent**: Drafts 5-Why/Fishbone hypotheses and corrective/preventive actions.
4. **Execution & Compliance Agent**: Tracks action verification and drafts 8D reports.

Every run and tool call will be persisted in `agent_runs` and `agent_logs`. Human approval remains mandatory for root cause acceptance, containment, action execution, and final 8D closure.

## 6. File Processing Architecture

- Uploaded evidence files will be stored outside the public web root under `STORAGE_PATH` (default `./storage`) using UUID-based filenames (`stored_filename`).
- Metadata and parse state are tracked in `evidence_files`.
- Planned deterministic parsers in `backend/src/parsers/` will extract PDF text and CSV inspection rows, flagging scanned PDFs as `needs_ocr` rather than fabricating content.
