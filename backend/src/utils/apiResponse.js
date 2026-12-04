/**
 * Sends a standardized success JSON response.
 */
export function sendSuccess(res, { statusCode = 200, message = 'OK', data = null, meta = null } = {}) {
  const payload = {
    success: true,
    message,
    data
  };

  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }

  if (res.locals?.requestId) {
    payload.requestId = res.locals.requestId;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized error JSON response.
 */
export function sendError(
  res,
  { statusCode = 500, code = 'INTERNAL_ERROR', message = 'An unexpected error occurred', details = null } = {}
) {
  const payload = {
    success: false,
    error: {
      code,
      message
    }
  };

  if (details !== null && details !== undefined) {
    payload.error.details = details;
  }

  if (res.locals?.requestId) {
    payload.requestId = res.locals.requestId;
  }

  return res.status(statusCode).json(payload);
}

export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'APP_ERROR', details = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
