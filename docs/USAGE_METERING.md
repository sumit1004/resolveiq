# ResolveIQ — Organization Usage Metering

- **Tracked Metrics (`organization_usage_meters`):** `cases_created`, `ai_runs`, `ai_tokens`, `storage_bytes`, `report_exports` keyed by `(organization_id, period_ym)` (`YYYY-MM` monthly reset).
- **Idempotency (`usage_events`):** Every metered event uses a unique `idempotency_key` (`INSERT IGNORE`) so retries never double-count usage.
- **Blocked/Failed Operations:** Failed or `403`/`429`-blocked requests are not counted as successful metered usage.
