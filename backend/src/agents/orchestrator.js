import env from '../config/env.js';
import { hasPermission } from '../config/permissions.js';
import { AGENT_ERROR_CODES, AgentError } from './agentErrors.js';
import defaultContextLoader from './agentContext.js';
import { getAgentDefinition } from './agentRegistry.js';
import defaultAgentRunner from './agentRunner.js';
import { getPrompt } from './prompts/promptRegistry.js';
import defaultGeminiProvider from './providers/geminiProvider.js';
import { executeWithStructuredRetry } from './schemas/commonSchemas.js';
import { createToolExecutor } from './tools/toolExecutor.js';
import defaultToolRegistry from './tools/toolRegistry.js';

export function createOrchestrator({
  agentRunner = defaultAgentRunner,
  contextLoader = defaultContextLoader,
  provider = defaultGeminiProvider,
  toolRegistry = defaultToolRegistry,
  maxSteps = env.AGENT_MAX_STEPS,
  maxToolCalls = env.AGENT_MAX_TOOL_CALLS
} = {}) {
  const toolExecutor = createToolExecutor({
    toolRegistry,
    logEvent: (event) => agentRunner.recordLog(event)
  });

  return {
    async executeAgentRun({ caseId, agentName, runType = 'initial', actorUser }) {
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

      try {
        // Step 1: Execute allowlisted context-verification tool call through ToolExecutor
        stepsExecuted += 1;
        if (stepsExecuted > maxSteps) {
          throw new AgentError('Maximum agent steps exceeded', {
            statusCode: 500,
            code: AGENT_ERROR_CODES.MAX_STEPS_EXCEEDED
          });
        }

        if (agentDef.allowedTools.includes('get_case_snapshot')) {
          toolCallsCount += 1;
          if (toolCallsCount > maxToolCalls) {
            throw new AgentError('Maximum tool calls exceeded', {
              statusCode: 500,
              code: AGENT_ERROR_CODES.MAX_TOOL_CALLS_EXCEEDED
            });
          }

          await toolExecutor.executeTool({
            toolName: 'get_case_snapshot',
            input: { caseId },
            context: { runId, caseId, actorUser }
          });
        }

        // Step 2: Execute Gemini structured generation with Zod validation & controlled retry
        stepsExecuted += 1;
        if (stepsExecuted > maxSteps) {
          throw new AgentError('Maximum agent steps exceeded', {
            statusCode: 500,
            code: AGENT_ERROR_CODES.MAX_STEPS_EXCEEDED
          });
        }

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
    }
  };
}

export default createOrchestrator();
