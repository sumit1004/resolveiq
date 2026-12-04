# ResolveIQ — Tenant Data Export, Closure & Deletion

- **Data Export (`GET /api/organizations/current/export`):** Exports organization metadata and tenant-scoped case summaries.
- **Account Closure & Subscription Termination:** Cancelling subscription sets `cancel_at_period_end = 1`; closing an organization sets `organizations.status = 'closed'`, immediately blocking tenant API access.
- **Evidence & Backup Retention:**
  - Active database rows and `STORAGE_PATH/cases/<caseId>/` files are deleted upon verified offboarding/deletion execution.
  - **Backup Caveat:** Encrypted database backups (`DATABASE_BACKUP_RESTORE.md`) age out on their configured retention schedule (14-day daily / 8-week weekly); immediate point-deletion inside immutable historical backup archives is **not** implemented.
