import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { ROLES } from '../config/permissions.js';
import { estimateModelCost } from '../config/pricing.js';
import defaultCaseService from '../services/caseService.js';
import { AGENT_ERROR_CODES, AgentError } from './agentErrors.js';
import { getAgentDefinition } from './agentRegistry.js';

export const RUN_STATUSES = Object.freeze({
  QUEUED: 'queued',
  RUNNING: 'running',
  WAITING_FOR_INPUT: 'waiting_for_input',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
});

const ACTIVE_STATUSES = [
  RUN_STATUSES.QUEUED,
  RUN_STATUSES.RUNNING,
  RUN_STATUSES.WAITING_FOR_INPUT
];

export function createAgentRunner(db = defaultPool, caseService = defaultCaseService) {
  async function recordLog({
    agentRunId,
    caseId,
    eventType,
    toolName = null,
    message = null,
    inputJson = null,
    outputJson = null,
    status = 'info'
  }) {
    const logId = crypto.randomUUID();
    await db.query(
      `INSERT INTO agent_logs (
        id, agent_run_id, case_id, event_type, tool_name, message, input_json, output_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        logId,
        agentRunId,
        caseId,
        eventType,
        toolName,
        message,
        inputJson ? JSON.stringify(inputJson) : null,
        outputJson ? JSON.stringify(outputJson) : null,
        status
      ]
    );
    return logId;
  }

  return {
    recordLog,

    async startRun({
      caseId,
      agentName,
      runType = 'initial',
      promptVersion = null,
      modelName = null,
      inputSnapshot = null,
      actorUser
    }) {
      const agentDef = getAgentDefinition(agentName);
      if (!agentDef) {
        throw new AgentError(`Unknown specialist agent: "${agentName}"`, {
          statusCode: 400,
          code: AGENT_ERROR_CODES.UNKNOWN_AGENT
        });
      }

      await caseService.getCaseById(caseId, actorUser);

      // Prevent duplicate concurrent runs for the same case & agent
      const [activeRows] = await db.query(
        `SELECT id, status FROM agent_runs
         WHERE case_id = ? AND agent_name = ? AND status IN (?, ?, ?)
         LIMIT 1`,
        [caseId, agentName, ...ACTIVE_STATUSES]
      );

      if (activeRows.length > 0) {
        throw new AgentError(
          `An active "${agentName}" run (${activeRows[0].id}) is already in progress for this case`,
          { statusCode: 409, code: AGENT_ERROR_CODES.DUPLICATE_ACTIVE_RUN }
        );
      }

      const runId = crypto.randomUUID();
      const startedAt = new Date();

      await db.query(
        `INSERT INTO agent_runs (
          id, case_id, agent_name, run_type, status, input_snapshot,
          prompt_version, model_name, started_at, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          runId,
          caseId,
          agentName,
          runType,
          RUN_STATUSES.RUNNING,
          inputSnapshot ? JSON.stringify(inputSnapshot) : null,
          promptVersion,
          modelName,
          startedAt,
          actorUser.id
        ]
      );

      await recordLog({
        agentRunId: runId,
        caseId,
        eventType: 'specialist_started',
        message: `Started ${agentName} (${runType})`,
        status: 'info'
      });

      return {
        runId,
        startedAtMs: startedAt.getTime()
      };
    },

    async completeRun({
      runId,
      caseId,
      outputJson,
      modelName,
      inputTokens = 0,
      outputTokens = 0,
      startedAtMs,
      stepsExecuted = 1,
      toolCallsCount = 0
    }) {
      const completedAt = new Date();
      const durationMs = startedAtMs ? Math.max(0, Date.now() - startedAtMs) : null;
      const costInfo = estimateModelCost({ modelName, inputTokens, outputTokens });

      await db.query(
        `UPDATE agent_runs
         SET status = ?, output_json = ?, model_name = ?, input_tokens = ?, output_tokens = ?,
             estimated_cost = ?, completed_at = ?, duration_ms = ?, steps_executed = ?, tool_calls_count = ?
         WHERE id = ?`,
        [
          RUN_STATUSES.COMPLETED,
          JSON.stringify(outputJson),
          modelName,
          inputTokens,
          outputTokens,
          costInfo.estimatedCostUsd,
          completedAt,
          durationMs,
          stepsExecuted,
          toolCallsCount,
          runId
        ]
      );

      await recordLog({
        agentRunId: runId,
        caseId,
        eventType: 'model_result',
        message: 'Validated structured output persisted',
        outputJson: { confidence: outputJson?.confidence, durationMs },
        status: 'success'
      });
    },

    async failRun({
      runId,
      caseId,
      error,
      startedAtMs,
      stepsExecuted = 0,
      toolCallsCount = 0
    }) {
      const completedAt = new Date();
      const durationMs = startedAtMs ? Math.max(0, Date.now() - startedAtMs) : null;
      const errorCode = error?.code || 'AGENT_RUN_FAILED';
      const safeMessage = error?.message || 'Agent run failed';

      await db.query(
        `UPDATE agent_runs
         SET status = ?, error_code = ?, error_message = ?, completed_at = ?, duration_ms = ?,
             steps_executed = ?, tool_calls_count = ?
         WHERE id = ?`,
        [
          RUN_STATUSES.FAILED,
          errorCode,
          safeMessage.slice(0, 1000),
          completedAt,
          durationMs,
          stepsExecuted,
          toolCallsCount,
          runId
        ]
      );

      await recordLog({
        agentRunId: runId,
        caseId,
        eventType: 'error',
        message: safeMessage.slice(0, 500),
        outputJson: { errorCode },
        status: 'failed'
      });
    },

    async cancelRun(runId, actorUser) {
      const run = await this.getRunById(runId, actorUser);

      if (!ACTIVE_STATUSES.includes(run.status)) {
        throw new AgentError(`Run cannot be cancelled from status "${run.status}"`, {
          statusCode: 400,
          code: AGENT_ERROR_CODES.RUN_NOT_CANCELLABLE
        });
      }

      await db.query(
        `UPDATE agent_runs
         SET status = ?, completed_at = CURRENT_TIMESTAMP(3)
         WHERE id = ?`,
        [RUN_STATUSES.CANCELLED, runId]
      );

      await recordLog({
        agentRunId: runId,
        caseId: run.case_id,
        eventType: 'state_transition',
        message: `Run cancelled by user`,
        status: 'warning'
      });

      return this.getRunById(runId, actorUser);
    },

    async getRunById(runId, actorUser) {
      const [rows] = await db.query(
        `SELECT r.*, c.case_number
         FROM agent_runs r
         INNER JOIN cases c ON c.id = r.case_id
         WHERE r.id = ?
         LIMIT 1`,
        [runId]
      );
      const run = rows[0];
      if (!run) {
        throw new AgentError('Agent run not found', {
          statusCode: 404,
          code: AGENT_ERROR_CODES.RUN_NOT_FOUND
        });
      }

      await caseService.getCaseById(run.case_id, actorUser);
      return run;
    },

    async listRuns({ caseId, agentName, status, page = 1, limit = 20 } = {}, actorUser) {
      const conditions = [];
      const params = [];

      const isPrivileged =
        actorUser.role === ROLES.ADMIN || actorUser.role === ROLES.QUALITY_MANAGER;
      if (!isPrivileged) {
        conditions.push('(c.assigned_to = ? OR c.created_by = ?)');
        params.push(actorUser.id, actorUser.id);
      }

      if (caseId) {
        conditions.push('r.case_id = ?');
        params.push(caseId);
      }
      if (agentName) {
        conditions.push('r.agent_name = ?');
        params.push(agentName);
      }
      if (status) {
        conditions.push('r.status = ?');
        params.push(status);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const offset = (page - 1) * limit;

      const [rows] = await db.query(
        `SELECT r.id, r.case_id, c.case_number, r.agent_name, r.run_type, r.status,
                r.prompt_version, r.model_name, r.input_tokens, r.output_tokens,
                r.estimated_cost, r.started_at, r.completed_at, r.duration_ms,
                r.steps_executed, r.tool_calls_count, r.error_code, r.error_message, r.created_at
         FROM agent_runs r
         INNER JOIN cases c ON c.id = r.case_id
         ${whereClause}
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      return rows;
    },

    async getRunLogs(runId, actorUser) {
      await this.getRunById(runId, actorUser);
      const [rows] = await db.query(
        `SELECT id, agent_run_id, case_id, event_type, tool_name, message,
                input_json, output_json, status, created_at
         FROM agent_logs
         WHERE agent_run_id = ?
         ORDER BY created_at ASC`,
        [runId]
      );
      return rows;
    }
  };
}

export default createAgentRunner();
