import { z } from 'zod';
import { confidenceSchema } from './commonSchemas.js';
import { rcaSourceReferenceSchema } from './rcaSchemas.js';

export const AI_VALIDATION_STATUSES = Object.freeze([
  'unverified',
  'supported',
  'weakened',
  'inconclusive',
  'contradicted'
]);

export const HUMAN_DECISION_STATUSES = Object.freeze(['human_verified', 'human_rejected']);

export const ALL_VALIDATION_STATUSES = Object.freeze([
  ...AI_VALIDATION_STATUSES,
  ...HUMAN_DECISION_STATUSES
]);

export const EVIDENCE_COVERAGE_LEVELS = Object.freeze(['none', 'partial', 'adequate', 'strong']);

export const evaluationDimensionsSchema = z.object({
  sourceValidity: z.enum(['valid', 'partial', 'invalid', 'missing']),
  partBatchRelevance: z.enum(['direct', 'partial', 'unrelated', 'unknown']),
  timeRelevance: z.enum(['within_window', 'outside_window', 'unknown']),
  measurementConsistency: z.enum(['consistent', 'inconsistent', 'not_applicable', 'unknown']),
  evidenceReliability: z.enum(['high', 'medium', 'low'])
});

export const candidateValidationOutputSchema = z.object({
  candidateId: z.string().uuid(),
  causeTrack: z.enum(['occurrence', 'escape']),
  validationStatus: z.enum(AI_VALIDATION_STATUSES),
  confidence: confidenceSchema,
  confidenceReasoning: z.string().trim().min(1),
  supportingEvidenceCount: z.number().int().min(0),
  contradictingEvidenceCount: z.number().int().min(0),
  missingEvidenceCount: z.number().int().min(0),
  majorUncertainty: z.string().trim().min(1),
  evidenceCoverage: z.enum(EVIDENCE_COVERAGE_LEVELS),
  validationReasoning: z.string().trim().min(1),
  evaluationDimensions: evaluationDimensionsSchema,
  supportingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  contradictingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  missingEvidence: z.array(z.string().trim().min(1)).default([]),
  requiredInvestigation: z.array(z.string().trim().min(1)).default([])
});

export const rcaValidationOutputSchema = z.object({
  overallStatus: z.enum(['completed', 'insufficient_evidence']).default('completed'),
  summary: z.string().trim().min(1),
  candidateValidations: z.array(candidateValidationOutputSchema).default([])
});

export const humanReviewInputSchema = z.object({
  decision: z.enum(HUMAN_DECISION_STATUSES),
  justification: z
    .string()
    .trim()
    .min(10, 'Justification must be at least 10 characters')
    .max(2000, 'Justification cannot exceed 2000 characters'),
  validation_version_id: z.string().uuid().nullable().optional()
});
