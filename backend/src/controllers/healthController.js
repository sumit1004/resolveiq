import env from '../config/env.js';
import { checkDatabaseConnection } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/health
 * Reports server status, database connection status, and application environment.
 * Never exposes database credentials or raw internal error messages.
 */
export async function getHealth(_req, res, next) {
  try {
    const dbStatus = await checkDatabaseConnection();
    const isHealthy = dbStatus.connected;

    return sendSuccess(res, {
      statusCode: isHealthy ? 200 : 503,
      message: isHealthy ? 'Service is healthy' : 'Service is degraded: database unavailable',
      data: {
        status: isHealthy ? 'ok' : 'degraded',
        environment: env.NODE_ENV,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: {
          status: dbStatus.connected ? 'connected' : 'disconnected'
        }
      }
    });
  } catch (error) {
    return next(error);
  }
}
