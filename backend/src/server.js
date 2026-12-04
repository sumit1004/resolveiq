import fs from 'node:fs';
import env from './config/env.js';
import { checkDatabaseConnection, closeDatabasePool } from './config/database.js';
import createApp from './app.js';

async function startServer() {
  // Ensure local storage directory exists
  fs.mkdirSync(env.RESOLVED_STORAGE_PATH, { recursive: true });

  const app = createApp();

  const dbStatus = await checkDatabaseConnection();
  if (dbStatus.connected) {
    console.log('✅ MySQL database connection verified.');
  } else {
    console.warn(
      `⚠️  MySQL database is currently unreachable (${dbStatus.code}). Server will start in degraded mode.`
    );
  }

  const server = app.listen(env.PORT, () => {
    console.log(`🚀 ResolveIQ backend listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
  server.requestTimeout = env.REQUEST_TIMEOUT_MS;
  server.headersTimeout = Math.min(env.REQUEST_TIMEOUT_MS + 5000, 65000);

  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Starting graceful shutdown...`);
    server.close(async (err) => {
      if (err) {
        console.error('Error closing HTTP server:', err);
        process.exit(1);
      }
      try {
        await closeDatabasePool();
        console.log('MySQL connection pool closed.');
        process.exit(0);
      } catch (poolError) {
        console.error('Error closing MySQL connection pool:', poolError);
        process.exit(1);
      }
    });

    // Force exit if shutdown takes longer than 10 seconds
    setTimeout(() => {
      console.error('Graceful shutdown timed out; forcing exit.');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('❌ Failed to start ResolveIQ backend:', error);
  process.exit(1);
});
