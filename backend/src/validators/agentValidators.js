import { z } from 'zod';
import { AGENT_NAMES } from '../agents/agentRegistry.js';
import { RUN_STATUSES } from '../agents/agentRunner.js';

export const runIdParamSchema = z.object({
  id: z.string().uuid('Invalid agent run ID format')
});

export const startAgentRunSchema = z.object({
  case_id: z.string().uuid('Invalid case ID format'),
  agent_name: z.enum(Object.values(AGENT_NAMES)),
  run_type: z.enum(['initial', 'reinvestigation', 'report', 'verification']).default('initial')
});

export const listAgentRunsQuerySchema = z.object({
  case_id: z.string().uuid().optional(),
  agent_name: z.enum(Object.values(AGENT_NAMES)).optional(),
  status: z.enum(Object.values(RUN_STATUSES)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});
