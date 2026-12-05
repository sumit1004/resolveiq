import { Router } from 'express';
import defaultAuthController from '../controllers/authController.js';
import {
  optionalAuth as defaultOptionalAuth,
  requireAuth as defaultRequireAuth
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { loginRateLimiter as defaultLoginLimiter } from '../middleware/rateLimiters.js';
import { validateRequest } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema } from '../validators/authValidators.js';

export function createAuthRoutes({
  authController = defaultAuthController,
  requireAuth = defaultRequireAuth,
  optionalAuth = defaultOptionalAuth,
  loginLimiter = defaultLoginLimiter
} = {}) {
  const router = Router();

  router.post('/login', loginLimiter, validateRequest({ body: loginSchema }), authController.login);
  router.post('/logout', requireAuth, requireCsrf, authController.logout);
  router.get('/session', optionalAuth, authController.session);
  router.get('/me', requireAuth, authController.me);
  router.post(
    '/change-password',
    requireAuth,
    requireCsrf,
    validateRequest({ body: changePasswordSchema }),
    authController.changePassword
  );

  return router;
}

export default createAuthRoutes();
