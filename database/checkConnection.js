import pool, { closeDatabasePool } from '../backend/src/config/database.js';
import env from '../backend/src/config/env.js';

async function checkConnection() {
  try {
    const connection = await pool.getConnection();
    try {
      const [rows] = await connection.query('SELECT VERSION() AS version, DATABASE() AS dbName');
      const [tables] = await connection.query('SHOW TABLES');
      console.log('✅ Database connection successful.');
      console.log(`   Host: ${env.DB_HOST}:${env.DB_PORT}`);
      console.log(`   Database: ${rows[0]?.dbName}`);
      console.log(`   MySQL Version: ${rows[0]?.version}`);
      console.log(`   Tables (${tables.length}):`, tables.map((t) => Object.values(t)[0]).join(', ') || 'none');
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error(`❌ Database connection failed (${error.code || 'ERROR'}): ${error.message}`);
    process.exitCode = 1;
  } finally {
    await closeDatabasePool();
  }
}

checkConnection();
