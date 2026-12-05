import { Router } from 'express';
import { requireAuth as defaultRequireAuth } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import defaultNotificationService from '../services/notificationService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createNotificationRoutes({
  notificationService = defaultNotificationService,
  requireAuth = defaultRequireAuth
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const unreadOnly = req.query.unreadOnly === 'true';
      const notifications = await notificationService.listUserNotifications(
        req.user.id,
        req.user.organizationId || null,
        { unreadOnly }
      );
      return sendSuccess(res, { data: { notifications } });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/read', requireCsrf, async (req, res, next) => {
    try {
      const result = await notificationService.markNotificationRead(req.params.id, req.user.id);
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/mark-all-read', requireCsrf, async (req, res, next) => {
    try {
      const result = await notificationService.markAllRead(
        req.user.id,
        req.user.organizationId || null
      );
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createNotificationRoutes();
