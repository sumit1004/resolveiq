import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool, { closeDatabasePool, ensureDatabaseExists } from '../backend/src/config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function ensureMigrationsTable(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      filename VARCHAR(255) NOT NULL,
      checksum VARCHAR(64) NOT NULL,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_schema_migrations_filename (filename)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

function splitSqlStatements(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((stmt) =>
      stmt
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter((stmt) => stmt.length > 0);
}

async function runMigrations() {
  await ensureDatabaseExists();
  const connection = await pool.getConnection();
  try {
    await ensureMigrationsTable(connection);

    const files = (await fs.readdir(MIGRATIONS_DIR))
      .filter((file) => file.endsWith('.sql'))
      .sort();

    if (files.length === 0) {
      console.log('No migration files found.');
      return;
    }

    const [appliedRows] = await connection.query(
      'SELECT filename, checksum FROM schema_migrations'
    );
    const appliedMap = new Map(appliedRows.map((row) => [row.filename, row.checksum]));

    for (const filename of files) {
      const filePath = path.join(MIGRATIONS_DIR, filename);
      const sqlContent = await fs.readFile(filePath, 'utf8');
      const checksum = crypto.createHash('sha256').update(sqlContent).digest('hex');

      if (appliedMap.has(filename)) {
        const existingChecksum = appliedMap.get(filename);
        if (existingChecksum !== checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration "${filename}". Aborting to protect schema integrity.`
          );
        }
        console.log(`⏭️  Skipping already applied migration: ${filename}`);
        continue;
      }

      console.log(`🔄 Applying migration: ${filename}...`);
      const statements = splitSqlStatements(sqlContent);

      try {
        for (const statement of statements) {
          await connection.query(statement);
        }

        await connection.query(
          'INSERT INTO schema_migrations (filename, checksum) VALUES (?, ?)',
          [filename, checksum]
        );
        console.log(`✅ Applied migration: ${filename}`);
      } catch (migrationError) {
        console.error(`❌ Migration failed in ${filename}: ${migrationError.message}`);
        throw migrationError;
      }
    }

    console.log('🎉 All migrations are up to date.');
  } finally {
    connection.release();
    await closeDatabasePool();
  }
}

runMigrations().catch((error) => {
  console.error('❌ Migration runner failed:', error.message);
  process.exit(1);
});
