import env from '../config/env.js';
import { checkDatabaseConnection } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getAiProviderStatus() {
  const key = String(env.GEMINI_API_KEY || '').trim();
  const configured =
    key.length > 10 &&
    !key.includes('replace_with') &&
    !key.includes('replace_me');

  return {
    provider: 'gemini',
    configured,
    model: env.GEMINI_MODEL
  };
}

/**
 * GET /api/health/live
 * Lightweight liveness probe for process/container monitors.
 */
export function getLiveness(_req, res) {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Service is live',
    data: {
      status: 'live',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    }
  });
}

/**
 * GET /api/health/ready
 * Readiness probe checking database connectivity and AI provider configuration status.
 * Never exposes database credentials, API keys, environment variables, or file paths.
 */
export async function getReadiness(_req, res, next) {
  try {
    const dbStatus = await checkDatabaseConnection();
    const aiProvider = getAiProviderStatus();
    const isReady = dbStatus.connected;

    return sendSuccess(res, {
      statusCode: isReady ? 200 : 503,
      message: isReady ? 'Service is ready' : 'Service is not ready: database unavailable',
      data: {
        status: isReady ? 'ready' : 'not_ready',
        environment: env.NODE_ENV,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: {
          status: dbStatus.connected ? 'connected' : 'disconnected'
        },
        aiProvider
      }
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/health
 * Reports server status, database connection status, and safe AI provider config status.
 * Never exposes database credentials, API keys, or raw internal error messages.
 */
export async function getHealth(_req, res, next) {
  try {
    const dbStatus = await checkDatabaseConnection();
    const aiProvider = getAiProviderStatus();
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
        },
        aiProvider
      }
    });
  } catch (error) {
    return next(error);
  }
}
