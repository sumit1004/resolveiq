import { z } from 'zod';
import { confidenceSchema } from './commonSchemas.js';

export const FISHBONE_CATEGORIES = Object.freeze([
  'Man',
  'Machine',
  'Method',
  'Material',
  'Measurement',
  'Environment'
]);

export const RCA_VALIDATION_STATUSES = Object.freeze([
  'supported',
  'partially_supported',
  'unverified',
  'contradicted'
]);

export const rcaSourceReferenceSchema = z.object({
  evidenceId: z.string().uuid(),
  referenceType: z.enum(['page', 'row', 'document']),
  referenceNumber: z.number().int().positive().nullable().optional(),
  excerpt: z.string().trim().max(500).nullable().optional()
});

export const fiveWhyEntrySchema = z.object({
  pathLabel: z.string().trim().min(1).max(120).default('Primary Path'),
  sequenceNumber: z.number().int().min(1).max(5),
  question: z.string().trim().min(1),
  proposedAnswer: z.string().trim().nullable().optional(),
  explanation: z.string().trim().min(1),
  supportingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  contradictingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  confidence: confidenceSchema,
  status: z.enum(RCA_VALIDATION_STATUSES),
  isHypothesis: z.boolean().default(true),
  missingInformation: z.array(z.string().trim().min(1)).default([])
});

export const fishboneCauseSchema = z.object({
  category: z.enum(FISHBONE_CATEGORIES),
  causeDescription: z.string().trim().min(1),
  reasoning: z.string().trim().min(1),
  supportingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  contradictingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  confidence: confidenceSchema,
  validationStatus: z.enum(RCA_VALIDATION_STATUSES),
  isDirectEvidence: z.boolean().default(false),
  requiredAdditionalEvidence: z.array(z.string().trim().min(1)).default([])
});

export const causeCandidateSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1),
  reasoning: z.string().trim().min(1),
  groundingType: z.enum(['directly_supported', 'inferred', 'hypothesis']).default('hypothesis'),
  confidence: confidenceSchema,
  validationStatus: z.enum(RCA_VALIDATION_STATUSES),
  supportingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  contradictingEvidence: z.array(rcaSourceReferenceSchema).default([]),
  evidenceGaps: z.array(z.string().trim().min(1)).default([])
});

export const causalPathSchema = z.object({
  pathLabel: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1),
  plausibility: confidenceSchema
});

export const rcaOutputSchema = z.object({
  analysisStatus: z.enum(['completed', 'insufficient_evidence']).default('completed'),
  problemStatement: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  overallConfidence: confidenceSchema,
  observedFacts: z.array(z.string().trim().min(1)).default([]),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  missingInformation: z.array(z.string().trim().min(1)).default([]),
  causalPaths: z.array(causalPathSchema).default([]),
  fiveWhys: z.array(fiveWhyEntrySchema).default([]),
  fishbone: z
    .object({
      Man: z.array(fishboneCauseSchema).default([]),
      Machine: z.array(fishboneCauseSchema).default([]),
      Method: z.array(fishboneCauseSchema).default([]),
      Material: z.array(fishboneCauseSchema).default([]),
      Measurement: z.array(fishboneCauseSchema).default([]),
      Environment: z.array(fishboneCauseSchema).default([])
    })
    .default({
      Man: [],
      Machine: [],
      Method: [],
      Material: [],
      Measurement: [],
      Environment: []
    }),
  occurrenceCauses: z.array(causeCandidateSchema).default([]),
  escapeCauses: z.array(causeCandidateSchema).default([])
});
