import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/apiResponse.js';

function createRateLimiter({ windowMs, max, code, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    handler: (_req, res) =>
      sendError(res, {
        statusCode: 429,
        code,
        message
      })
  });
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  code: 'LOGIN_RATE_LIMIT_EXCEEDED',
  message: 'Too many login attempts. Please try again in 15 minutes.'
});

export const authSensitiveRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  code: 'AUTH_RATE_LIMIT_EXCEEDED',
  message: 'Too many authentication requests. Please try again shortly.'
});

export const aiWorkflowRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  code: 'AI_WORKFLOW_RATE_LIMIT_EXCEEDED',
  message: 'Too many AI workflow executions. Please wait before retrying.'
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
  message: 'Too many file uploads. Please wait before uploading more evidence.'
});

export const expensiveOpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  code: 'OPERATION_RATE_LIMIT_EXCEEDED',
  message: 'Too many processing requests. Please try again shortly.'
});
