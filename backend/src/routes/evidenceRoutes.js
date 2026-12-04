import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import defaultEvidenceController from '../controllers/evidenceController.js';
import {
  requireAuth as defaultRequireAuth,
  requirePermission as defaultRequirePermission
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { validateRequest } from '../middleware/validate.js';
import { caseIdParamSchema } from '../validators/caseValidators.js';

export function createEvidenceRoutes({
  evidenceController = defaultEvidenceController,
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', requirePermission(PERMISSIONS.EVIDENCE_VIEW), evidenceController.listAllEvidence);

  router.get(
    '/:id',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.getEvidenceById
  );

  router.get(
    '/:id/download',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.downloadEvidence
  );

  router.post(
    '/:id/process',
    requireCsrf,
    requirePermission(PERMISSIONS.EVIDENCE_UPLOAD),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.processEvidence
  );

  router.get(
    '/:id/extraction',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.getEvidenceExtraction
  );

  router.delete(
    '/:id',
    requireCsrf,
    requirePermission(PERMISSIONS.EVIDENCE_UPLOAD),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.archiveEvidence
  );

  return router;
}

export default createEvidenceRoutes();
