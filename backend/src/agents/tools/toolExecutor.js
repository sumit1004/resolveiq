import { hasPermission } from '../../config/permissions.js';
import { AGENT_ERROR_CODES, AgentError } from '../agentErrors.js';
import defaultToolRegistry from './toolRegistry.js';

export function createToolExecutor({
  toolRegistry = defaultToolRegistry,
  logEvent = async () => {}
} = {}) {
  return {
    async executeTool({ toolName, input, context }) {
      const { runId, caseId, actorUser } = context;

      const tool = toolRegistry.getTool(toolName);
      if (!tool) {
        await logEvent({
          agentRunId: runId,
          caseId,
          eventType: 'error',
          toolName,
          message: `Rejected unknown tool "${toolName}"`,
          status: 'failed'
        });
        throw new AgentError(`Unknown or unregistered tool: "${toolName}"`, {
          statusCode: 400,
          code: AGENT_ERROR_CODES.UNKNOWN_TOOL
        });
      }

      if (tool.requiredPermission && !hasPermission(actorUser?.role, tool.requiredPermission)) {
        await logEvent({
          agentRunId: runId,
          caseId,
          eventType: 'error',
          toolName,
          message: `Permission denied for tool "${toolName}"`,
          status: 'failed'
        });
        throw new AgentError(`Permission denied for tool "${toolName}"`, {
          statusCode: 403,
          code: AGENT_ERROR_CODES.TOOL_PERMISSION_DENIED
        });
      }

      const parsedInput = tool.inputSchema.safeParse(input);
      if (!parsedInput.success) {
        const details = parsedInput.error.issues.map((i) => ({
          field: i.path.join('.') || 'root',
          message: i.message
        }));
        await logEvent({
          agentRunId: runId,
          caseId,
          eventType: 'error',
          toolName,
          message: `Invalid input for tool "${toolName}"`,
          inputJson: input,
          outputJson: { details },
          status: 'failed'
        });
        throw new AgentError(`Invalid input for tool "${toolName}"`, {
          statusCode: 400,
          code: AGENT_ERROR_CODES.TOOL_INPUT_INVALID,
          details
        });
      }

      // Enforce case isolation if tool input specifies caseId
      if (parsedInput.data.caseId && parsedInput.data.caseId !== caseId) {
        throw new AgentError('Tool caseId does not match the active run caseId', {
          statusCode: 403,
          code: AGENT_ERROR_CODES.TOOL_PERMISSION_DENIED
        });
      }

      await logEvent({
        agentRunId: runId,
        caseId,
        eventType: 'tool_call',
        toolName,
        message: `Executing tool ${toolName}`,
        inputJson: parsedInput.data,
        status: 'info'
      });

      const rawOutput = await tool.handler(parsedInput.data, context);
      const parsedOutput = tool.outputSchema.safeParse(rawOutput);

      if (!parsedOutput.success) {
        await logEvent({
          agentRunId: runId,
          caseId,
          eventType: 'error',
          toolName,
          message: `Tool "${toolName}" returned invalid output`,
          status: 'failed'
        });
        throw new AgentError(`Tool "${toolName}" output failed schema validation`, {
          statusCode: 500,
          code: AGENT_ERROR_CODES.TOOL_OUTPUT_INVALID
        });
      }

      await logEvent({
        agentRunId: runId,
        caseId,
        eventType: 'tool_result',
        toolName,
        message: `Completed tool ${toolName}`,
        outputJson: parsedOutput.data,
        status: 'success'
      });

      return parsedOutput.data;
    }
  };
}

export default createToolExecutor();
