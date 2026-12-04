import defaultAgentRunner from '../agents/agentRunner.js';
import defaultOrchestrator from '../agents/orchestrator.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createAgentController({
  orchestrator = defaultOrchestrator,
  agentRunner = defaultAgentRunner
} = {}) {
  return {
    async startRun(req, res, next) {
      try {
        const run = await orchestrator.executeAgentRun({
          caseId: req.body.case_id,
          agentName: req.body.agent_name,
          runType: req.body.run_type,
          actorUser: req.user
        });

        return sendSuccess(res, {
          statusCode: 201,
          message: 'Agent run completed',
          data: { run }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listRuns(req, res, next) {
      try {
        const runs = await agentRunner.listRuns(
          {
            caseId: req.query.case_id,
            agentName: req.query.agent_name,
            status: req.query.status,
            page: req.query.page,
            limit: req.query.limit
          },
          req.user
        );

        return sendSuccess(res, {
          statusCode: 200,
          message: 'Agent runs retrieved',
          data: { runs }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getRunById(req, res, next) {
      try {
        const run = await agentRunner.getRunById(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Agent run retrieved',
          data: { run }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getRunLogs(req, res, next) {
      try {
        const logs = await agentRunner.getRunLogs(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Agent run logs retrieved',
          data: { logs }
        });
      } catch (error) {
        return next(error);
      }
    },

    async cancelRun(req, res, next) {
      try {
        const run = await agentRunner.cancelRun(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Agent run cancelled',
          data: { run }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createAgentController();
