import { z } from 'zod';

export const APPROVAL_DECISIONS = Object.freeze(['approved', 'rejected', 'changes_requested']);

export const actionReviewBodySchema = z.object({
  decision: z.enum(APPROVAL_DECISIONS),
  justification: z
    .string()
    .trim()
    .min(10, 'Justification must be at least 10 characters')
    .max(2000, 'Justification cannot exceed 2000 characters'),
  plan_version: z.coerce.number().int().positive().optional()
});

export const caseActionParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format'),
  actionId: z.string().uuid('Invalid action ID format')
});
