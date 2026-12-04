# ResolveIQ — Database Backup & Restore Runbook

## 1. Operational Targets (Proposed, Not Guaranteed)
- **Proposed RPO (Recovery Point Objective):** 24 hours (daily automated full backup) — *or 1 hour if binary log archiving is enabled on managed MySQL.*
- **Proposed RTO (Recovery Time Objective):** 60 minutes for single-instance database restore and application verification.

---

## 2. Full Database Backup Procedure

Run using `mysqldump` with `--single-transaction` (consistent InnoDB snapshot without locking tables):

```bash
BACKUP_DATE=$(date -u +"%Y%m%dT%H%M%SZ")
BACKUP_FILE="/var/backups/resolveiq/resolveiq_${BACKUP_DATE}.sql"

mysqldump \
  --single-transaction \
  --routines \
  --triggers \
  --set-gtid-purged=OFF \
  -h "${DB_HOST}" \
  -P "${DB_PORT}" \
  -u "${DB_USER}" \
  "${DB_NAME}" > "${BACKUP_FILE}"
```

*(Store credentials in `~/.my.cnf` with `0600` permissions rather than passing `-p` on the command line.)*

### Encryption & Access Restrictions
- Encrypt backups immediately at rest:
  ```bash
  gpg --symmetric --cipher-algo AES256 "${BACKUP_FILE}" && rm -f "${BACKUP_FILE}"
  chmod 600 "${BACKUP_FILE}.gpg"
  ```
- Restrict `/var/backups/resolveiq` to the backup service user (`chmod 700`).
- Sync encrypted backups off-host (e.g., private S3/GCS bucket with server-side encryption and object lock).

### Retention Policy
- Daily backups: retain 14 days.
- Weekly backups: retain 8 weeks.
- Monthly backups: retain 12 months.

---

## 3. Restore Verification Procedure (Non-Production Test Database Only)

> **CRITICAL:** Never run destructive restore tests against the live production database. Always restore into an isolated test database (e.g., `resolveiq_restore_test`).

1. Decrypt backup to a secure temporary file:
   ```bash
   gpg --decrypt "${BACKUP_FILE}.gpg" > /tmp/restore_verify.sql
   ```
2. Create an isolated verification database:
   ```sql
   DROP DATABASE IF EXISTS resolveiq_restore_test;
   CREATE DATABASE resolveiq_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Import dump into `resolveiq_restore_test`:
   ```bash
   mysql -h "${DB_HOST}" -P "${DB_PORT}" -u "${DB_USER}" resolveiq_restore_test < /tmp/restore_verify.sql
   rm -f /tmp/restore_verify.sql
   ```
4. Verify table count (`35` tables) and migration history (`12` rows in `schema_migrations`):
   ```sql
   USE resolveiq_restore_test;
   SHOW TABLES;
   SELECT COUNT(*) AS migration_count FROM schema_migrations;
   ```
5. Drop `resolveiq_restore_test` after verification completes.

### Phase 4A Verification Record
- Verified locally on MySQL `8.0.46`: `mysqldump --single-transaction --routines --triggers` of `resolveiq` restored cleanly into `resolveiq_restore_test` (`RESTORE_TABLES: 35`, `RESTORE_MIGRATIONS: 12`), then cleaned up.
