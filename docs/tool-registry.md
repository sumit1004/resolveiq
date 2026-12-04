# ResolveIQ — Tool Registry (Phase 2A)

All AI agent tools are registered centrally in `backend/src/agents/tools/toolRegistry.js` and executed through `toolExecutor.js`.

## Safety Guarantees

1. **Allowlist only:** Unregistered tool names are rejected with `UNKNOWN_TOOL`.
2. **Permission checks:** Each tool declares a `requiredPermission` enforced against `req.user.role`.
3. **Case isolation:** Tools accepting `caseId` must match the active run's `caseId`.
4. **Strict Zod contracts:** Both inputs (`TOOL_INPUT_INVALID`) and outputs (`TOOL_OUTPUT_INVALID`) are validated.
5. **No raw SQL or shell:** All database reads/writes delegate to Phase 1/2 application services.
6. **Audit logging:** Every invocation, result, and error is persisted in `agent_logs`.

## Registered Phase 2A Tools

| Tool Name | Permission | Description |
|---|---|---|
| `get_case_snapshot` | `cases.view` | Returns sanitized case metadata, quantities, and tolerances. |
| `list_case_evidence_metadata` | `evidence.view` | Lists active uploaded evidence metadata for the case. |
