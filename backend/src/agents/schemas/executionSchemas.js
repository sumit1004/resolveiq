import { z } from 'zod';

export const PROGRESS_CATEGORIES = Object.freeze([
  'started',
  'progress',
  'blocked',
  'ready_for_verification',
  'clarification_required'
]);

export const VERIFICATION_RESULTS = Object.freeze([
  'passed',
  'failed',
  'inconclusive'
]);

export const assignActionBodySchema = z.object({
  assigned_user_id: z.string().uuid('Valid user ID is required'),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Target date must be YYYY-MM-DD')
    .nullable()
    .optional(),
  instructions: z.string().trim().max(2000).nullable().optional()
});

export const progressUpdateBodySchema = z.object({
  category: z.enum(PROGRESS_CATEGORIES),
  update_text: z.string().trim().min(3, 'Progress update text is required').max(2000),
  self_reported_pct: z.coerce.number().int().min(0).max(100).nullable().optional()
});

export const completionEvidenceBodySchema = z.object({
  description: z.string().trim().min(5, 'Evidence description must be at least 5 characters').max(1000)
});

export const submitVerificationBodySchema = z.object({
  notes: z.string().trim().max(2000).optional()
});

export const verifyActionBodySchema = z
  .object({
    result: z.enum(VERIFICATION_RESULTS),
    verification_notes: z.string().trim().min(5, 'Verification notes are required').max(2000),
    missing_information: z.array(z.string().trim().min(1)).default([])
  })
  .superRefine((data, ctx) => {
    if (data.result === 'failed' && data.verification_notes.trim().length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['verification_notes'],
        message: 'Failed verification requires detailed justification (at least 10 characters)'
      });
    }
    if (data.result === 'inconclusive' && (!data.missing_information || data.missing_information.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['missing_information'],
        message: 'Inconclusive verification must identify missing information'
      });
    }
  });

export const closeCaseBodySchema = z.object({
  closure_justification: z
    .string()
    .trim()
    .min(10, 'Closure justification must be at least 10 characters')
    .max(2000)
});
