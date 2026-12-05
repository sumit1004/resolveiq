import env from '../config/env.js';
import { hasPermission } from '../config/permissions.js';
import { AGENT_ERROR_CODES, AgentError } from './agentErrors.js';
import defaultContextLoader from './agentContext.js';
import { getAgentDefinition } from './agentRegistry.js';
import defaultAgentRunner from './agentRunner.js';
import { getPrompt } from './prompts/promptRegistry.js';
import defaultGeminiProvider from './providers/geminiProvider.js';
import defaultCaseService from '../services/caseService.js';
import defaultEvidenceService from '../services/evidenceService.js';
import defaultExtractionService from '../services/extractionService.js';
import defaultInvestigationService from '../services/investigationService.js';
import defaultActionPlanService from '../services/actionPlanService.js';
import defaultRcaService from '../services/rcaService.js';
import defaultRcaValidationService from '../services/rcaValidationService.js';
import defaultNotificationService from '../services/notificationService.js';
import { executeWithStructuredRetry } from './schemas/commonSchemas.js';
import { runActionPlannerAgent } from './specialists/actionPlannerAgent.js';
import { runEvidenceInvestigatorAgent } from './specialists/evidenceInvestigatorAgent.js';
import { runIntakeTriageAgent } from './specialists/intakeTriageAgent.js';
import { runRootCauseAgent } from './specialists/rootCauseAgent.js';
import { runRcaValidationAgent } from './specialists/rcaValidationAgent.js';
import { createToolExecutor } from './tools/toolExecutor.js';
import defaultToolRegistry from './tools/toolRegistry.js';

export function createOrchestrator({
  agentRunner = defaultAgentRunner,
  contextLoader = defaultContextLoader,
  provider = defaultGeminiProvider,
  toolRegistry = defaultToolRegistry,
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService,
  extractionService = defaultExtractionService,
  investigationService = defaultInvestigationService,
  rcaService = defaultRcaService,
  rcaValidationService = defaultRcaValidationService,
  actionPlanService = defaultActionPlanService,
  notificationService = defaultNotificationService,
  maxSteps = env.AGENT_MAX_STEPS,
  maxToolCalls = env.AGENT_MAX_TOOL_CALLS
} = {}) {
  const toolExecutor = createToolExecutor({
    toolRegistry,
    logEvent: (event) => agentRunner.recordLog(event)
  });

  return {
    async executeAgentRun({
      caseId,
      agentName,
      runType = 'initial',
      actorUser,
      rcaVersionNumber = null
    }) {
      const agentDef = getAgentDefinition(agentName);
      if (!agentDef) {
        throw new AgentError(`Unknown specialist agent: "${agentName}"`, {
          statusCode: 400,
          code: AGENT_ERROR_CODES.UNKNOWN_AGENT
        });
      }

      if (!hasPermission(actorUser?.role, agentDef.requiredPermission)) {
        throw new AgentError('You do not have permission to run specialist agents', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      const promptDef = getPrompt(agentDef.promptId);
      const contextSnapshot = await contextLoader.loadCaseContext(caseId, actorUser);

      const { runId, startedAtMs } = await agentRunner.startRun({
        caseId,
        agentName,
        runType,
        promptVersion: promptDef.version,
        modelName: provider.getDefaultModel(),
        inputSnapshot: contextSnapshot,
        actorUser
      });

      let stepsExecuted = 0;
      let toolCallsCount = 0;

      const checkLimits = (steps, tools) => {
        if (steps > maxSteps) {
          throw new AgentError('Maximum agent steps exceeded', {
            statusCode: 500,
            code: AGENT_ERROR_CODES.MAX_STEPS_EXCEEDED
          });
        }
        if (tools > maxToolCalls) {
          throw new AgentError('Maximum tool calls exceeded', {
            statusCode: 500,
            code: AGENT_ERROR_CODES.MAX_TOOL_CALLS_EXCEEDED
          });
        }
      };

      try {
        if (
          agentName === 'intake_triage' ||
          agentName === 'evidence_investigator' ||
          agentName === 'root_cause_planner' ||
          agentName === 'root_cause_validator' ||
          agentName === 'action_planner'
        ) {
          let specialistResult;
          if (agentName === 'intake_triage') {
            specialistResult = await runIntakeTriageAgent({
              runId,
              caseId,
              actorUser,
              toolExecutor,
              provider,
              checkLimits
            });
          } else if (agentName === 'evidence_investigator') {
            specialistResult = await runEvidenceInvestigatorAgent({
              runId,
              caseId,
              runType,
              actorUser,
              toolExecutor,
              provider,
              checkLimits,
              investigationService
            });
          } else if (agentName === 'root_cause_planner') {
            specialistResult = await runRootCauseAgent({
              runId,
              caseId,
              runType,
              actorUser,
              toolExecutor,
              provider,
              checkLimits,
              investigationService,
              rcaService
            });
          } else if (agentName === 'root_cause_validator') {
            specialistResult = await runRcaValidationAgent({
              runId,
              caseId,
              rcaVersionNumber,
              actorUser,
              toolExecutor,
              provider,
              checkLimits,
              investigationService,
              rcaService,
              rcaValidationService
            });
          } else {
            specialistResult = await runActionPlannerAgent({
              runId,
              caseId,
              rcaVersionNumber,
              actorUser,
              toolExecutor,
              provider,
              checkLimits,
              investigationService,
              actionPlanService
            });
          }
          stepsExecuted = specialistResult.stepsExecuted;
          toolCallsCount = specialistResult.toolCallsCount;

          await agentRunner.completeRun({
            runId,
            caseId,
            outputJson: specialistResult.outputJson,
            modelName: specialistResult.modelName,
            inputTokens: specialistResult.inputTokens,
            outputTokens: specialistResult.outputTokens,
            startedAtMs,
            stepsExecuted,
            toolCallsCount
          });

          return agentRunner.getRunById(runId, actorUser);
        }

        // Default Phase 2A foundation flow for other specialist roles until 2D+
        stepsExecuted += 1;
        checkLimits(stepsExecuted, toolCallsCount);

        if (agentDef.allowedTools.includes('get_case_snapshot')) {
          toolCallsCount += 1;
          checkLimits(stepsExecuted, toolCallsCount);

          await toolExecutor.executeTool({
            toolName: 'get_case_snapshot',
            input: { caseId },
            context: { runId, caseId, actorUser }
          });
        }

        stepsExecuted += 1;
        checkLimits(stepsExecuted, toolCallsCount);

        const userPrompt = JSON.stringify({
          task: promptDef.purpose,
          caseSummary: contextSnapshot.caseSummary,
          evidenceSummary: contextSnapshot.evidenceSummary
        });

        const structured = await executeWithStructuredRetry({
          schema: agentDef.outputSchema,
          maxRetries: 1,
          providerCall: async () =>
            provider.generateStructuredContent({
              systemInstruction: promptDef.systemInstructions,
              prompt: userPrompt
            })
        });

        await agentRunner.completeRun({
          runId,
          caseId,
          outputJson: structured.data,
          modelName: structured.modelName || provider.getDefaultModel(),
          inputTokens: structured.usage.inputTokens,
          outputTokens: structured.usage.outputTokens,
          startedAtMs,
          stepsExecuted,
          toolCallsCount
        });

        return agentRunner.getRunById(runId, actorUser);
      } catch (error) {
        await agentRunner.failRun({
          runId,
          caseId,
          error,
          startedAtMs,
          stepsExecuted,
          toolCallsCount
        });
        throw error;
      }
    },

    async runFullPhase2Investigation({ caseId, runType = 'initial', actorUser }) {
      // 1. Validate case access & complaint data
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      const files = await evidenceService.listCaseEvidence(caseId, actorUser);

      // 2. Process any pending/uploaded evidence before investigation
      for (const file of files) {
        if (file.processing_status === 'uploaded' || file.processing_status === 'pending') {
          try {
            await extractionService.processEvidence(file.id, actorUser);
          } catch {
            // Failed extraction is persisted on evidence_files; continue safely
          }
        }
      }

      // Check for extraction failures before running Evidence Investigator
      const refreshedFiles = await evidenceService.listCaseEvidence(caseId, actorUser);
      const failedFiles = refreshedFiles.filter((f) => f.processing_status === 'failed');

      // 3. Execute Intake & Triage Specialist
      const triageRun = await this.executeAgentRun({
        caseId,
        agentName: 'intake_triage',
        runType,
        actorUser
      });

      if (failedFiles.length > 0) {
        await notificationService.notifyQualityManagers({
          organizationId: caseRecord.organization_id || actorUser.organizationId,
          caseId,
          notificationType: 'agent_attention_required',
          title: `Evidence extraction attention needed (${caseRecord.case_number})`,
          body: `${failedFiles.length} evidence file(s) failed extraction.`,
          actionUrl: `/cases/${caseId}?tab=evidence`,
          idempotencyPrefix: `evfail:${caseId}:${triageRun?.id || 'run'}`
        });
        return {
          status: 'waiting_for_evidence',
          reason: `${failedFiles.length} evidence file(s) failed extraction and must be resolved before Evidence Investigation.`,
          triageRun,
          investigationRun: null
        };
      }

      // 4. Execute Evidence Investigator Specialist
      const investigationRun = await this.executeAgentRun({
        caseId,
        agentName: 'evidence_investigator',
        runType,
        actorUser
      });

      // 5. Update case status if still in 'new' or 'under_review'
      if (caseRecord.status === 'new' || caseRecord.status === 'under_review') {
        await caseService.updateCaseStatus(
          caseId,
          'investigating',
          'Phase 2 AI Intake & Evidence Investigation completed',
          actorUser
        );
      }

      await notificationService.notifyQualityManagers({
        organizationId: caseRecord.organization_id || actorUser.organizationId,
        caseId,
        notificationType: 'investigation_ready',
        title: `Investigation ready for review (${caseRecord.case_number})`,
        body: 'AI Triage and Evidence Investigation completed. Human review is required.',
        actionUrl: `/cases/${caseId}?tab=investigation`,
        idempotencyPrefix: `invdone:${caseId}:${investigationRun?.id || 'run'}`
      });

      return {
        status: 'completed',
        triageRun,
        investigationRun
      };
    }
  };
}

export default createOrchestrator();
