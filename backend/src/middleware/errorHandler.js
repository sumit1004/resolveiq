import env from '../config/env.js';
import { AppError, sendError } from '../utils/apiResponse.js';

/**
 * Handles unmatched routes with a consistent 404 JSON response.
 */
export function notFoundHandler(req, res) {
  res.locals.errorCode = 'NOT_FOUND';
  return sendError(res, {
    statusCode: 404,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

/**
 * Centralized Express error handler.
 * Prevents leaking internal stack traces, secrets, or database credentials to clients.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    res.locals.errorCode = err.code;
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details
    });
  }

  // Handle malformed JSON payloads from express.json()
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    res.locals.errorCode = 'INVALID_JSON';
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON in request body'
    });
  }

  res.locals.errorCode = err?.code || 'INTERNAL_SERVER_ERROR';

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      severity: 'error',
      requestId: req.id,
      errorClass: err?.name || 'Error',
      errorCode: res.locals.errorCode,
      message: env.NODE_ENV === 'production' ? 'Unhandled server error' : err?.message || 'Unhandled server error',
      stack: env.NODE_ENV === 'development' ? err?.stack : undefined
    })
  );

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected internal error occurred'
  });
}
