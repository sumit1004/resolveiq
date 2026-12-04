import { z } from 'zod';

export const getCaseSnapshotInputSchema = z.object({
  caseId: z.string().uuid()
});

export const getCaseSnapshotOutputSchema = z.object({
  id: z.string().uuid(),
  case_number: z.string(),
  part_number: z.string(),
  batch_number: z.string(),
  defect_description: z.string(),
  severity: z.string(),
  status: z.string(),
  rejected_quantity: z.number().int().nonnegative(),
  inspected_quantity: z.number().int().nullable(),
  measurement_value: z.union([z.number(), z.string()]).nullable(),
  measurement_unit: z.string().nullable(),
  tolerance_min: z.union([z.number(), z.string()]).nullable(),
  tolerance_max: z.union([z.number(), z.string()]).nullable()
});

export const listCaseEvidenceInputSchema = z.object({
  caseId: z.string().uuid()
});

export const listCaseEvidenceOutputSchema = z.object({
  files: z.array(
    z.object({
      id: z.string().uuid(),
      original_filename: z.string(),
      file_extension: z.string(),
      document_type: z.string().nullable(),
      processing_status: z.string()
    })
  )
});
