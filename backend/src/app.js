import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import {
  aiWorkflowRateLimiter,
  authSensitiveRateLimiter,
  expensiveOpRateLimiter,
  uploadRateLimiter
} from './middleware/rateLimiters.js';
import { AppError, sendError } from './utils/apiResponse.js';

export function createApp({
  customApiRoutes = null,
  allowedOrigins = env.ALLOWED_ORIGINS_LIST,
  enableRateLimiting = true
} = {}) {
  const app = express();

  app.set('trust proxy', 1);

  // Request tracking and structured logging
  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);

  // Security headers
  app.use(helmet());

  // Request timeout safeguard
  app.use((req, res, next) => {
    res.setTimeout(env.REQUEST_TIMEOUT_MS, () => {
      if (!res.headersSent) {
        sendError(res, {
          statusCode: 504,
          code: 'REQUEST_TIMEOUT',
          message: 'Request timed out'
        });
      }
    });
    next();
  });

  // Strict CORS configuration with explicit trusted origin allowlist
  const trustedOrigins = new Set(allowedOrigins || [env.FRONTEND_URL]);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (trustedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(
          new AppError('Origin not allowed by CORS policy', {
            statusCode: 403,
            code: 'CORS_ORIGIN_DENIED'
          })
        );
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token']
    })
  );

  // Rate limiting (in-process store; suited for single-instance deployment)
  if (enableRateLimiting) {
    const apiLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) =>
        sendError(res, {
          statusCode: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests, please try again later'
        })
    });
    app.use('/api', apiLimiter);
    app.use('/api/auth', authSensitiveRateLimiter);
    app.use('/api/agents', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/evidence', uploadRateLimiter);
    app.post('/api/cases/:id/triage', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/investigate', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/run-workflow', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/rca', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/rca/validate', aiWorkflowRateLimiter);
    app.post('/api/cases/:id/action-plans/generate', aiWorkflowRateLimiter);
    app.post('/api/evidence/:id/process', expensiveOpRateLimiter);
    app.get('/api/cases/:id/8d-report', expensiveOpRateLimiter);
  }

  // Body parsers
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // API routes
  app.use('/api', customApiRoutes || apiRoutes);

  // 404 and centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
