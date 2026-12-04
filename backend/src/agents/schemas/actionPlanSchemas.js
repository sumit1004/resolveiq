import { z } from 'zod';
import { rcaSourceReferenceSchema } from './rcaSchemas.js';

export const ACTION_TYPES = Object.freeze([
  'correction',
  'containment',
  'corrective',
  'preventive',
  'escape_prevention'
]);

export const ACTION_STATUSES = Object.freeze([
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'assigned',
  'in_progress',
  'submitted_for_verification',
  'verified',
  'failed_verification',
  'cancelled'
]);

export const PLAN_OWNER_ROLES = Object.freeze([
  'quality_manager',
  'production_manager',
  'inspection_engineer',
  'admin'
]);

export const actionVerificationItemSchema = z.object({
  actionTitle: z.string().trim().min(1).max(255),
  verificationMethod: z.string().trim().min(1),
  requiredRecord: z.string().trim().min(1),
  acceptanceCriteria: z.string().trim().min(1),
  observationPeriodOrSample: z.string().trim().max(255).nullable().optional(),
  verificationOwnerRole: z.enum(PLAN_OWNER_ROLES),
  failureCondition: z.string().trim().min(1),
  escalationRecommendation: z.string().trim().min(1)
});

export const actionItemSchema = z.object({
  sourceCauseId: z.string().uuid(),
  causeTrack: z.enum(['occurrence', 'escape']),
  actionType: z.enum(ACTION_TYPES),
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1),
  causeRelationship: z.string().trim().min(1),
  expectedOutcome: z.string().trim().min(1),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  suggestedOwnerRole: z.enum(PLAN_OWNER_ROLES),
  suggestedDurationDays: z.number().int().positive().max(365).nullable().optional(),
  completionCriteria: z.string().trim().min(1),
  requiredEvidence: z.string().trim().min(1),
  supportingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  contradictingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  missingEvidence: z.array(z.string().trim().min(1)).default([]),
  limitations: z.array(z.string().trim().min(1)).default([])
});

export const actionPlannerOutputSchema = z.object({
  planSummary: z.string().trim().min(1),
  eligibility: z.object({
    eligible: z.boolean(),
    reason: z.string().trim().min(1)
  }),
  containmentRecommendations: z.array(actionItemSchema).default([]),
  correctiveActions: z.array(actionItemSchema).default([]),
  preventiveActions: z.array(actionItemSchema).default([]),
  escapePreventionActions: z.array(actionItemSchema).default([]),
  verificationPlan: z.array(actionVerificationItemSchema).default([]),
  missingInformation: z.array(z.string().trim().min(1)).default([]),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  limitations: z.array(z.string().trim().min(1)).default([])
});

export const generateActionPlanBodySchema = z.object({
  rca_version: z.coerce.number().int().positive().optional(),
  run_type: z.enum(['initial', 'reinvestigation', 'manual_rerun']).optional()
});

export const planIdParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format'),
  planId: z.string().uuid('Invalid action plan ID format')
});

export const planVersionParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format'),
  planId: z.string().uuid('Invalid action plan ID format'),
  version: z.coerce.number().int().positive('Invalid plan version number')
});
