# ResolveIQ — Database Migration Runbook

## 1. Migration Architecture
- Migrations reside in `database/migrations/` (`001_initial_schema.sql` through `012_execution_compliance_8d.sql`).
- Execution is managed by `database/migrate.js`, which tracks applied filenames and SHA-256 checksums in `schema_migrations`.
- Modifying an already-applied migration causes `migrate.js` to abort with a checksum mismatch error to protect schema integrity.

## 2. Pre-Migration Checklist
1. Confirm target `DB_HOST`, `DB_NAME`, and credentials in `.env`.
2. Take a full database backup before applying migrations to staging or production (see `DATABASE_BACKUP_RESTORE.md`).
3. Verify connectivity:
   ```bash
   cd backend && npm run db:check
   ```

## 3. Applying Migrations
```bash
cd backend && npm run db:migrate
```
Expected output:
- Already-applied migrations print `⏭️  Skipping already applied migration: ...`
- New migrations print `🔄 Applying migration: ...`

## 4. Rollback Strategy
- `database/migrate.js` is forward-only. If a migration introduces an issue in staging/production:
  1. Stop the backend application to halt writes.
  2. Restore from the pre-migration `mysqldump` snapshot into a verified database or execute an explicit tested compensating down-migration script.
  3. Re-run `npm run db:check` and `GET /api/health/ready`.
