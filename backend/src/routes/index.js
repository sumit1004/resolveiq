import { Router } from 'express';
import agentRoutes from './agentRoutes.js';
import authRoutes from './authRoutes.js';
import caseRoutes from './caseRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import evidenceRoutes from './evidenceRoutes.js';
import healthRoutes from './healthRoutes.js';
import userRoutes from './userRoutes.js';

export function createApiRoutes(customRoutes = {}) {
  const router = Router();

  router.use('/health', customRoutes.healthRoutes || healthRoutes);
  router.use('/auth', customRoutes.authRoutes || authRoutes);
  router.use('/users', customRoutes.userRoutes || userRoutes);
  router.use('/cases', customRoutes.caseRoutes || caseRoutes);
  router.use('/evidence', customRoutes.evidenceRoutes || evidenceRoutes);
  router.use('/dashboard', customRoutes.dashboardRoutes || dashboardRoutes);
  router.use('/agents', customRoutes.agentRoutes || agentRoutes);

  return router;
}

export default createApiRoutes();
