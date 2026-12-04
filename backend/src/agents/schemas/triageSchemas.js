import { z } from 'zod';
import { confidenceSchema, sourceReferenceSchema } from './commonSchemas.js';

export const intakeTriageOutputSchema = z.object({
  complaintSummary: z.string().trim().min(1),
  extractedFacts: z.array(z.string().trim().min(1)).default([]),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  missingInformation: z.array(z.string().trim().min(1)).default([]),
  recommendedSeverity: z.enum(['low', 'medium', 'high', 'critical']),
  severityReason: z.string().trim().min(1),
  riskIndicators: z.array(z.string().trim().min(1)).default([]),
  suggestedRole: z.enum([
    'quality_manager',
    'production_manager',
    'inspection_engineer',
    'pending_review'
  ]),
  routingReason: z.string().trim().min(1),
  confidence: confidenceSchema,
  sourceReferences: z.array(sourceReferenceSchema).default([])
});
