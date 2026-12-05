import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import defaultCaseController from '../controllers/caseController.js';
import defaultEvidenceController from '../controllers/evidenceController.js';
import {
  requireAuth as defaultRequireAuth,
  requirePermission as defaultRequirePermission
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { handleEvidenceUpload as defaultUploadMiddleware } from '../middleware/upload.js';
import { validateRequest } from '../middleware/validate.js';
import {
  assignActionBodySchema,
  closeCaseBodySchema,
  completionEvidenceBodySchema,
  progressUpdateBodySchema,
  submitVerificationBodySchema,
  verifyActionBodySchema
} from '../agents/schemas/executionSchemas.js';
import {
  actionReviewBodySchema,
  caseActionParamSchema
} from '../agents/schemas/actionApprovalSchemas.js';
import {
  generateActionPlanBodySchema,
  planIdParamSchema,
  planVersionParamSchema
} from '../agents/schemas/actionPlanSchemas.js';
import { humanReviewInputSchema } from '../agents/schemas/rcaValidationSchemas.js';
import {
  assignCaseSchema,
  caseIdParamSchema,
  createCaseSchema,
  listCasesQuerySchema,
  rcaCauseReviewParamSchema,
  rcaVersionParamSchema,
  updateCaseSchema,
  updateCaseStatusSchema
} from '../validators/caseValidators.js';

export function createCaseRoutes({
  caseController = defaultCaseController,
  evidenceController = defaultEvidenceController,
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission,
  uploadMiddleware = defaultUploadMiddleware
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ query: listCasesQuerySchema }),
    caseController.listCases
  );

  router.post(
    '/intake',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_CREATE),
    validateRequest({ body: createCaseSchema }),
    caseController.createUnifiedIntake
  );

  router.post(
    '/',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_CREATE),
    validateRequest({ body: createCaseSchema }),
    caseController.createCase
  );

  router.get(
    '/:id',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseById
  );

  router.patch(
    '/:id',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_UPDATE),
    validateRequest({ params: caseIdParamSchema, body: updateCaseSchema }),
    caseController.updateCase
  );

  router.patch(
    '/:id/assign',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_ASSIGN),
    validateRequest({ params: caseIdParamSchema, body: assignCaseSchema }),
    caseController.assignCase
  );

  router.patch(
    '/:id/status',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_UPDATE),
    validateRequest({ params: caseIdParamSchema, body: updateCaseStatusSchema }),
    caseController.updateCaseStatus
  );

  router.get(
    '/:id/logs',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.listCaseLogs
  );

  router.get(
    '/:id/triage',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseTriage
  );

  router.post(
    '/:id/triage',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: caseIdParamSchema }),
    caseController.runCaseTriage
  );

  router.get(
    '/:id/investigation',
    requirePermission(PERMISSIONS.CASES_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseInvestigation
  );

  router.post(
    '/:id/investigate',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: caseIdParamSchema }),
    caseController.runCaseInvestigation
  );

  router.post(
    '/:id/run-workflow',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: caseIdParamSchema }),
    caseController.runFullWorkflow
  );

  router.post(
    '/:id/rca',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: caseIdParamSchema }),
    caseController.runCaseRca
  );

  router.get(
    '/:id/rca',
    requirePermission(PERMISSIONS.RCA_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseRca
  );

  router.get(
    '/:id/rca/versions',
    requirePermission(PERMISSIONS.RCA_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.listCaseRcaVersions
  );

  router.get(
    '/:id/rca/versions/:version',
    requirePermission(PERMISSIONS.RCA_VIEW),
    validateRequest({ params: rcaVersionParamSchema }),
    caseController.getCaseRcaVersion
  );

  router.post(
    '/:id/rca/:version/validate',
    requireCsrf,
    requirePermission(PERMISSIONS.INVESTIGATION_RUN),
    validateRequest({ params: rcaVersionParamSchema }),
    caseController.validateCaseRcaVersion
  );

  router.get(
    '/:id/rca/:version/validation',
    requirePermission(PERMISSIONS.RCA_VIEW),
    validateRequest({ params: rcaVersionParamSchema }),
    caseController.getCaseRcaValidation
  );

  router.get(
    '/:id/rca/:version/validation/history',
    requirePermission(PERMISSIONS.RCA_VIEW),
    validateRequest({ params: rcaVersionParamSchema }),
    caseController.getCaseRcaValidationHistory
  );

  router.post(
    '/:id/rca/:version/causes/:causeId/review',
    requireCsrf,
    requirePermission(PERMISSIONS.RCA_REVIEW),
    validateRequest({ params: rcaCauseReviewParamSchema, body: humanReviewInputSchema }),
    caseController.reviewCaseRcaCause
  );

  router.post(
    '/:id/action-plans/generate',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_CREATE),
    validateRequest({ params: caseIdParamSchema, body: generateActionPlanBodySchema }),
    caseController.generateCaseActionPlan
  );

  router.get(
    '/:id/action-plans',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.listCaseActionPlans
  );

  router.get(
    '/:id/action-plans/:planId',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: planIdParamSchema }),
    caseController.getCaseActionPlanById
  );

  router.get(
    '/:id/action-plans/:planId/versions',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: planIdParamSchema }),
    caseController.listCaseActionPlanVersions
  );

  router.get(
    '/:id/action-plans/:planId/versions/:version',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: planVersionParamSchema }),
    caseController.getCaseActionPlanVersion
  );

  router.post(
    '/:id/action-plans/:planId/submit-for-approval',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_CREATE),
    validateRequest({ params: planIdParamSchema }),
    caseController.submitActionPlanForApproval
  );

  router.post(
    '/:id/action-plans/:planId/review',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_APPROVE),
    validateRequest({ params: planIdParamSchema, body: actionReviewBodySchema }),
    caseController.reviewActionPlan
  );

  router.post(
    '/:id/actions/:actionId/review',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_APPROVE),
    validateRequest({ params: caseActionParamSchema, body: actionReviewBodySchema }),
    caseController.reviewCorrectiveAction
  );

  router.get(
    '/:id/action-plans/:planId/approval-history',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: planIdParamSchema }),
    caseController.getActionPlanApprovalHistory
  );

  router.get(
    '/:id/pending-approvals',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.listCasePendingApprovals
  );

  router.post(
    '/:id/actions/:actionId/assign',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_ASSIGN),
    validateRequest({ params: caseActionParamSchema, body: assignActionBodySchema }),
    caseController.assignCorrectiveAction
  );

  router.post(
    '/:id/actions/:actionId/start',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseActionParamSchema }),
    caseController.startCorrectiveAction
  );

  router.post(
    '/:id/actions/:actionId/progress',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseActionParamSchema, body: progressUpdateBodySchema }),
    caseController.addActionProgressUpdate
  );

  router.post(
    '/:id/actions/:actionId/completion-evidence',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseActionParamSchema }),
    uploadMiddleware,
    validateRequest({ body: completionEvidenceBodySchema }),
    caseController.uploadActionCompletionEvidence
  );

  router.post(
    '/:id/actions/:actionId/submit-verification',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseActionParamSchema, body: submitVerificationBodySchema }),
    caseController.submitActionForVerification
  );

  router.post(
    '/:id/actions/:actionId/verification',
    requireCsrf,
    requirePermission(PERMISSIONS.ACTIONS_VERIFY),
    validateRequest({ params: caseActionParamSchema, body: verifyActionBodySchema }),
    caseController.verifyCorrectiveAction
  );

  router.get(
    '/:id/actions/:actionId/execution',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseActionParamSchema }),
    caseController.getActionExecutionDetails
  );

  router.get(
    '/:id/compliance',
    requirePermission(PERMISSIONS.ACTIONS_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseCompliance
  );

  router.get(
    '/:id/8d-report',
    requirePermission(PERMISSIONS.REPORTS_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    caseController.getCaseEightDReport
  );

  router.post(
    '/:id/8d-report/prepare',
    requireCsrf,
    requirePermission(PERMISSIONS.REPORTS_GENERATE),
    validateRequest({ params: caseIdParamSchema }),
    caseController.prepareCaseEightDReport
  );

  router.post(
    '/:id/close',
    requireCsrf,
    requirePermission(PERMISSIONS.CASES_CLOSE),
    validateRequest({ params: caseIdParamSchema, body: closeCaseBodySchema }),
    caseController.closeComplaintCase
  );

  router.post(
    '/:id/evidence',
    requireCsrf,
    requirePermission(PERMISSIONS.EVIDENCE_UPLOAD),
    validateRequest({ params: caseIdParamSchema }),
    uploadMiddleware,
    evidenceController.uploadCaseEvidence
  );

  router.get(
    '/:id/evidence',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.listCaseEvidence
  );

  router.get(
    '/:id/extracted-content',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.listCaseExtractedContent
  );

  router.get(
    '/:id/evidence/search',
    requirePermission(PERMISSIONS.EVIDENCE_VIEW),
    validateRequest({ params: caseIdParamSchema }),
    evidenceController.searchCaseEvidence
  );

  return router;
}

export default createCaseRoutes();
