import mysql from 'mysql2/promise';
import env from './env.js';

const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 10,
  idleTimeout: 60000,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  charset: 'utf8mb4',
  timezone: 'Z'
});

/**
 * Verifies MySQL connectivity with a lightweight query.
 * Never returns or throws raw database credentials.
 */
export async function checkDatabaseConnection() {
  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();
      return { connected: true };
    } finally {
      connection.release();
    }
  } catch (error) {
    return {
      connected: false,
      code: error?.code || 'DB_CONNECTION_ERROR'
    };
  }
}

export async function closeDatabasePool() {
  await pool.end();
}

export default pool;
