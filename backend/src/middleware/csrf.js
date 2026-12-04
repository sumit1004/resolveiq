import crypto from 'node:crypto';
import { AppError } from '../utils/apiResponse.js';
import { hashToken } from '../utils/cookies.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Validates the X-CSRF-Token header against the session's stored csrf_token_hash
 * on all state-changing authenticated requests.
 */
export function requireCsrf(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  if (!req.session?.csrfTokenHash) {
    return next(
      new AppError('Missing active session for CSRF validation', {
        statusCode: 403,
        code: 'CSRF_INVALID'
      })
    );
  }

  const headerToken = req.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || headerToken.length === 0) {
    return next(
      new AppError('Missing CSRF token', {
        statusCode: 403,
        code: 'CSRF_MISSING'
      })
    );
  }

  const incomingHash = hashToken(headerToken);
  const expectedBuf = Buffer.from(req.session.csrfTokenHash, 'utf8');
  const incomingBuf = Buffer.from(incomingHash, 'utf8');

  if (
    expectedBuf.length !== incomingBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, incomingBuf)
  ) {
    return next(
      new AppError('Invalid CSRF token', {
        statusCode: 403,
        code: 'CSRF_INVALID'
      })
    );
  }

  return next();
}
