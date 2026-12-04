import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import defaultAgentController from '../controllers/agentController.js';
import {
  requireAuth as defaultRequireAuth,
  requirePermission as defaultRequirePermission
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listAgentRunsQuerySchema,
  runIdParamSchema,
  startAgentRunSchema
} from '../validators/agentValidators.js';

export function createAgentRoutes({
  agentController = defaultAgentController,
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.post(
    '/runs',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ body: startAgentRunSchema }),
    agentController.startRun
  );

  router.get(
    '/runs',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ query: listAgentRunsQuerySchema }),
    agentController.listRuns
  );

  router.get(
    '/runs/:id',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: runIdParamSchema }),
    agentController.getRunById
  );

  router.get(
    '/runs/:id/logs',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: runIdParamSchema }),
    agentController.getRunLogs
  );

  router.post(
    '/runs/:id/cancel',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: runIdParamSchema }),
    agentController.cancelRun
  );

  return router;
}

export default createAgentRoutes();
