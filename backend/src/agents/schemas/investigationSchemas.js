import { z } from 'zod';
import { confidenceSchema } from './commonSchemas.js';

export const FINDING_CATEGORIES = [
  'measurement_deviation',
  'batch_pattern',
  'inspection_gap',
  'production_pattern',
  'data_inconsistency',
  'missing_record',
  'historical_similarity',
  'other'
];

export const FINDING_STATUSES = ['supported', 'partially_supported', 'conflicting', 'unverified'];

export const findingSourceInputSchema = z.object({
  evidenceId: z.string().uuid(),
  referenceType: z.enum(['page', 'row', 'document']),
  referenceNumber: z.number().int().positive().nullable().optional(),
  excerpt: z.string().trim().max(500).nullable().optional()
});

export const findingItemSchema = z.object({
  findingTitle: z.string().trim().min(1).max(255),
  findingDescription: z.string().trim().min(1),
  findingCategory: z.enum(FINDING_CATEGORIES),
  findingStatus: z.enum(FINDING_STATUSES),
  classification: z.enum(['fact', 'observation', 'inference']),
  extractedValues: z.record(z.any()).nullable().optional(),
  confidence: confidenceSchema,
  sources: z.array(findingSourceInputSchema).default([]),
  supersedesFindingId: z.string().uuid().nullable().optional()
});

export const contradictionItemSchema = z.object({
  description: z.string().trim().min(1),
  sourceA: z.string().trim().min(1),
  sourceB: z.string().trim().min(1),
  conflictingValues: z.string().trim().min(1),
  whyItMatters: z.string().trim().min(1),
  recommendedVerificationStep: z.string().trim().min(1)
});

export const missingEvidenceItemSchema = z.object({
  requestedInformation: z.string().trim().min(1).max(255),
  reason: z.string().trim().min(1),
  relevantPartBatch: z.string().trim().max(150).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium')
});

export const evidenceInvestigatorOutputSchema = z.object({
  investigationSummary: z.string().trim().min(1),
  observations: z.array(z.string().trim().min(1)).default([]),
  findings: z.array(findingItemSchema).default([]),
  contradictions: z.array(contradictionItemSchema).default([]),
  missingEvidence: z.array(missingEvidenceItemSchema).default([]),
  confidence: confidenceSchema
});
