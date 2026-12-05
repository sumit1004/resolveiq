import { Router } from 'express';
import agentRoutes from './agentRoutes.js';
import authRoutes from './authRoutes.js';
import billingRoutes from './billingRoutes.js';
import caseRoutes from './caseRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import evidenceRoutes from './evidenceRoutes.js';
import healthRoutes from './healthRoutes.js';
import myWorkRoutes from './myWorkRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import portalRoutes from './portalRoutes.js';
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
  router.use('/organizations', customRoutes.organizationRoutes || organizationRoutes);
  router.use('/billing', customRoutes.billingRoutes || billingRoutes);
  router.use('/portal', customRoutes.portalRoutes || portalRoutes);
  router.use('/notifications', customRoutes.notificationRoutes || notificationRoutes);
  router.use('/my-work', customRoutes.myWorkRoutes || myWorkRoutes);

  return router;
}

export default createApiRoutes();
