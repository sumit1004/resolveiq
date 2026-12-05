import mysql from 'mysql2/promise';
import env from './env.js';

const isLocalNonProdHost =
  env.NODE_ENV !== 'production' && (env.DB_HOST === 'localhost' || env.DB_HOST === '127.0.0.1');
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' || isLocalNonProdHost;

const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  allowPublicKeyRetrieval,
  waitForConnections: true,
  connectionLimit: env.DB_POOL_LIMIT || 10,
  maxIdle: env.DB_POOL_LIMIT || 10,
  idleTimeout: 60000,
  connectTimeout: env.DB_CONNECT_TIMEOUT_MS || 10000,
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

export async function ensureDatabaseExists() {
  const safeDbName = env.DB_NAME.replace(/`/g, '');
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    allowPublicKeyRetrieval,
    charset: 'utf8mb4'
  });
  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await connection.end();
  }
}

export async function closeDatabasePool() {
  await pool.end();
}

export default pool;
