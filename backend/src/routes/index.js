import { Router } from 'express';
import healthRoutes from './healthRoutes.js';

const router = Router();

router.use('/health', healthRoutes);

// Future Phase 1B+ routes:
// router.use('/auth', authRoutes);
// router.use('/cases', caseRoutes);
// router.use('/evidence', evidenceRoutes);
// router.use('/agents', agentRoutes);

export default router;
