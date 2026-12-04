import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import defaultDashboardController from '../controllers/dashboardController.js';
import {
  requireAuth as defaultRequireAuth,
  requirePermission as defaultRequirePermission
} from '../middleware/auth.js';

export function createDashboardRoutes({
  dashboardController = defaultDashboardController,
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    requirePermission(PERMISSIONS.DASHBOARD_VIEW),
    dashboardController.getDashboard
  );
  router.get(
    '/summary',
    requirePermission(PERMISSIONS.DASHBOARD_VIEW),
    dashboardController.getDashboard
  );

  return router;
}

export default createDashboardRoutes();
