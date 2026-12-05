import defaultOrchestrator from '../agents/orchestrator.js';
import defaultActivityService from '../services/activityService.js';
import defaultCaseService from '../services/caseService.js';
import defaultInvestigationService from '../services/investigationService.js';
import defaultActionApprovalService from '../services/actionApprovalService.js';
import defaultActionExecutionService from '../services/actionExecutionService.js';
import defaultActionPlanService from '../services/actionPlanService.js';
import defaultCompliance8dService from '../services/compliance8dService.js';
import defaultRcaService from '../services/rcaService.js';
import defaultRcaValidationService from '../services/rcaValidationService.js';
import defaultTriageService from '../services/triageService.js';
import defaultIntakeService from '../services/intakeService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createCaseController(
  caseService = defaultCaseService,
  activityService = defaultActivityService,
  triageService = defaultTriageService,
  orchestrator = defaultOrchestrator,
  investigationService = defaultInvestigationService,
  rcaService = defaultRcaService,
  rcaValidationService = defaultRcaValidationService,
  actionPlanService = defaultActionPlanService,
  actionApprovalService = defaultActionApprovalService,
  actionExecutionService = defaultActionExecutionService,
  compliance8dService = defaultCompliance8dService
) {
  return {
    async createUnifiedIntake(req, res, next) {
      try {
        const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : [];
        const result = await defaultIntakeService.submitUnifiedComplaint({
          organizationId: req.user.organizationId || null,
          payload: req.body || {},
          files,
          intakeSource: req.body?.intake_source || 'other',
          actorUser: req.user,
          createPortalToken: false,
          triggerAutonomousTriage: false
        });
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Complaint registered via unified intake',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async createCase(req, res, next) {
      try {
        const created = await caseService.createCase(req.body, req.user);
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Complaint case created successfully',
          data: { case: created }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCases(req, res, next) {
      try {
        const result = await caseService.listCases(req.query, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Cases retrieved',
          data: { cases: result.cases },
          meta: result.meta
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseById(req, res, next) {
      try {
        const caseRecord = await caseService.getCaseById(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case retrieved',
          data: { case: caseRecord }
        });
      } catch (error) {
        return next(error);
      }
    },

    async updateCase(req, res, next) {
      try {
        const updated = await caseService.updateCase(req.params.id, req.body, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case updated successfully',
          data: { case: updated }
        });
      } catch (error) {
        return next(error);
      }
    },

    async assignCase(req, res, next) {
      try {
        const updated = await caseService.assignCase(
          req.params.id,
          req.body.assigned_to,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case assignment updated',
          data: { case: updated }
        });
      } catch (error) {
        return next(error);
      }
    },

    async updateCaseStatus(req, res, next) {
      try {
        const updated = await caseService.updateCaseStatus(
          req.params.id,
          req.body.status,
          req.body.reason,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: `Case status updated to ${updated.status}`,
          data: { case: updated }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseLogs(req, res, next) {
      try {
        await caseService.getCaseById(req.params.id, req.user);
        const logs = await activityService.listCaseActivities(req.params.id);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case activity logs retrieved',
          data: { logs }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseTriage(req, res, next) {
      try {
        const latest = await triageService.getLatestTriage(req.params.id, req.user);
        const history = await triageService.listTriageHistory(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case triage results retrieved',
          data: { latest, history }
        });
      } catch (error) {
        return next(error);
      }
    },

    async runCaseTriage(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.params.id,
          agentName: 'intake_triage',
          runType: req.body?.run_type || 'initial',
          actorUser: req.user
        });
        const latest = await triageService.getLatestTriage(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Intake & Triage completed',
          data: { run, triage: latest }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseInvestigation(req, res, next) {
      try {
        const investigation = await investigationService.getInvestigationState(
          req.params.id,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case investigation state retrieved',
          data: investigation
        });
      } catch (error) {
        return next(error);
      }
    },

    async runCaseInvestigation(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.params.id,
          agentName: 'evidence_investigator',
          runType: req.body?.run_type || 'initial',
          actorUser: req.user
        });
        const investigation = await investigationService.getInvestigationState(
          req.params.id,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Evidence investigation completed',
          data: { run, ...investigation }
        });
      } catch (error) {
        return next(error);
      }
    },

    async runFullWorkflow(req, res, next) {
      try {
        const result = await orchestrator.runFullPhase2Investigation({
          caseId: req.params.id,
          runType: req.body?.run_type || 'initial',
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 201,
          message:
            result.status === 'completed'
              ? 'Full Phase 2 investigation workflow completed'
              : 'Workflow paused: evidence extraction requires attention',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async runCaseRca(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.params.id,
          agentName: 'root_cause_planner',
          runType: req.body?.run_type || 'initial',
          actorUser: req.user
        });
        const rca = await rcaService.getLatestRca(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Root Cause Analysis completed',
          data: { run, ...rca }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseRca(req, res, next) {
      try {
        const rca = await rcaService.getLatestRca(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case RCA retrieved',
          data: rca
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseRcaVersions(req, res, next) {
      try {
        const versions = await rcaService.listRcaVersions(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case RCA versions retrieved',
          data: { versions }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseRcaVersion(req, res, next) {
      try {
        const version = await rcaService.getRcaVersion(
          req.params.id,
          req.params.version,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case RCA version retrieved',
          data: { version }
        });
      } catch (error) {
        return next(error);
      }
    },

    async validateCaseRcaVersion(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.params.id,
          agentName: 'root_cause_validator',
          runType: req.body?.run_type || 'initial',
          actorUser: req.user,
          rcaVersionNumber: Number(req.params.version)
        });
        const validationState = await rcaValidationService.getLatestValidation(
          req.params.id,
          req.params.version,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 201,
          message: 'RCA validation completed',
          data: { run, ...validationState }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseRcaValidation(req, res, next) {
      try {
        const validationState = await rcaValidationService.getLatestValidation(
          req.params.id,
          req.params.version,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case RCA validation retrieved',
          data: validationState
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseRcaValidationHistory(req, res, next) {
      try {
        const history = await rcaValidationService.getValidationHistory(
          req.params.id,
          req.params.version,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case RCA validation history retrieved',
          data: history
        });
      } catch (error) {
        return next(error);
      }
    },

    async reviewCaseRcaCause(req, res, next) {
      try {
        const result = await rcaValidationService.submitHumanReview({
          caseId: req.params.id,
          rcaVersionNumber: req.params.version,
          causeId: req.params.causeId,
          decision: req.body.decision,
          justification: req.body.justification,
          validationVersionId: req.body.validation_version_id || null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Human root cause review recorded',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async generateCaseActionPlan(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.params.id,
          agentName: 'action_planner',
          runType: req.body?.run_type || 'initial',
          actorUser: req.user,
          rcaVersionNumber: req.body?.rca_version ? Number(req.body.rca_version) : null
        });
        const plan = run.output_json || null;
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Action plan generated',
          data: { run, plan }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseActionPlans(req, res, next) {
      try {
        const plans = await actionPlanService.listActionPlans(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case action plans retrieved',
          data: { plans }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseActionPlanById(req, res, next) {
      try {
        const plan = await actionPlanService.getActionPlanById(
          req.params.id,
          req.params.planId,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case action plan retrieved',
          data: { plan }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseActionPlanVersions(req, res, next) {
      try {
        const versions = await actionPlanService.listPlanVersions(
          req.params.id,
          req.params.planId,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case action plan versions retrieved',
          data: { versions }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseActionPlanVersion(req, res, next) {
      try {
        const version = await actionPlanService.getPlanVersion(
          req.params.id,
          req.params.planId,
          req.params.version,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case action plan version retrieved',
          data: { version }
        });
      } catch (error) {
        return next(error);
      }
    },

    async submitActionPlanForApproval(req, res, next) {
      try {
        const plan = await actionApprovalService.submitPlanForApproval({
          caseId: req.params.id,
          planId: req.params.planId,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Action plan submitted for approval',
          data: { plan }
        });
      } catch (error) {
        return next(error);
      }
    },

    async reviewActionPlan(req, res, next) {
      try {
        const plan = await actionApprovalService.reviewPlan({
          caseId: req.params.id,
          planId: req.params.planId,
          decision: req.body.decision,
          justification: req.body.justification,
          planVersion: req.body.plan_version ?? null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: `Action plan ${req.body.decision}`,
          data: { plan }
        });
      } catch (error) {
        return next(error);
      }
    },

    async reviewCorrectiveAction(req, res, next) {
      try {
        const plan = await actionApprovalService.reviewAction({
          caseId: req.params.id,
          actionId: req.params.actionId,
          decision: req.body.decision,
          justification: req.body.justification,
          planVersion: req.body.plan_version ?? null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: `Corrective action ${req.body.decision}`,
          data: { plan }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getActionPlanApprovalHistory(req, res, next) {
      try {
        const history = await actionApprovalService.getApprovalHistory(
          req.params.id,
          req.params.planId,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Approval history retrieved',
          data: { history }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCasePendingApprovals(req, res, next) {
      try {
        const pendingPlans = await actionApprovalService.listPendingApprovals(
          req.params.id,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Pending approvals retrieved',
          data: { pendingPlans }
        });
      } catch (error) {
        return next(error);
      }
    },

    async assignCorrectiveAction(req, res, next) {
      try {
        const execution = await actionExecutionService.assignAction({
          caseId: req.params.id,
          actionId: req.params.actionId,
          assignedUserId: req.body.assigned_user_id,
          targetDate: req.body.target_date ?? null,
          instructions: req.body.instructions ?? null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Corrective action assigned',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async startCorrectiveAction(req, res, next) {
      try {
        const execution = await actionExecutionService.startAction({
          caseId: req.params.id,
          actionId: req.params.actionId,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Corrective action started',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async addActionProgressUpdate(req, res, next) {
      try {
        const execution = await actionExecutionService.addProgressUpdate({
          caseId: req.params.id,
          actionId: req.params.actionId,
          category: req.body.category,
          updateText: req.body.update_text,
          selfReportedPct: req.body.self_reported_pct ?? null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Progress update recorded',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async uploadActionCompletionEvidence(req, res, next) {
      try {
        const execution = await actionExecutionService.attachCompletionEvidence({
          caseId: req.params.id,
          actionId: req.params.actionId,
          file: req.file,
          description: req.body.description,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Completion evidence linked to action',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async submitActionForVerification(req, res, next) {
      try {
        const execution = await actionExecutionService.submitForVerification({
          caseId: req.params.id,
          actionId: req.params.actionId,
          notes: req.body?.notes ?? null,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Action submitted for verification',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async verifyCorrectiveAction(req, res, next) {
      try {
        const execution = await actionExecutionService.verifyAction({
          caseId: req.params.id,
          actionId: req.params.actionId,
          result: req.body.result,
          verificationNotes: req.body.verification_notes,
          missingInformation: req.body.missing_information || [],
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: `Action verification recorded: ${req.body.result}`,
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async getActionExecutionDetails(req, res, next) {
      try {
        const execution = await actionExecutionService.getExecutionDetails(
          req.params.id,
          req.params.actionId,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Action execution details retrieved',
          data: execution
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseCompliance(req, res, next) {
      try {
        const compliance = await compliance8dService.getCaseCompliance(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case compliance summary retrieved',
          data: { compliance }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getCaseEightDReport(req, res, next) {
      try {
        const data = await compliance8dService.getEightDReport(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case 8D report retrieved',
          data
        });
      } catch (error) {
        return next(error);
      }
    },

    async prepareCaseEightDReport(req, res, next) {
      try {
        const data = await compliance8dService.prepareEightDReport(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Case 8D report draft prepared',
          data
        });
      } catch (error) {
        return next(error);
      }
    },

    async closeComplaintCase(req, res, next) {
      try {
        const updatedCase = await compliance8dService.closeCase({
          caseId: req.params.id,
          closureJustification: req.body.closure_justification,
          actorUser: req.user
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case closed successfully',
          data: { case: updatedCase }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createCaseController();
