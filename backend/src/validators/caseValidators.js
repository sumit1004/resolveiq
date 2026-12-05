import { z } from 'zod';
import { CASE_SEVERITIES, VALID_CASE_STATUSES } from '../config/caseStatus.js';

const optionalTrimmedString = (max) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(max).nullable().optional()
  );

const optionalNumber = z.preprocess(
  (val) => (val === '' || val === undefined ? null : val),
  z.coerce.number().finite().nullable().optional()
);

const optionalDateString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date format')
    .nullable()
    .optional()
);

function applyCaseCrossFieldValidation(data, ctx) {
  if (
    data.rejected_quantity !== undefined &&
    data.rejected_quantity !== null &&
    data.rejected_quantity < 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rejected_quantity'],
      message: 'Rejected quantity cannot be negative'
    });
  }

  if (
    data.inspected_quantity !== undefined &&
    data.inspected_quantity !== null &&
    data.inspected_quantity <= 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['inspected_quantity'],
      message: 'Inspected quantity must be positive when supplied'
    });
  }

  if (
    data.rejected_quantity !== undefined &&
    data.rejected_quantity !== null &&
    data.inspected_quantity !== undefined &&
    data.inspected_quantity !== null &&
    data.rejected_quantity > data.inspected_quantity
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rejected_quantity'],
      message: 'Rejected quantity cannot exceed inspected quantity'
    });
  }

  if (
    data.tolerance_min !== undefined &&
    data.tolerance_min !== null &&
    data.tolerance_max !== undefined &&
    data.tolerance_max !== null &&
    data.tolerance_min > data.tolerance_max
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['tolerance_max'],
      message: 'Minimum tolerance cannot exceed maximum tolerance'
    });
  }
}

export const caseIdParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format')
});

export const createCaseSchema = z
  .object({
    customer_name: optionalTrimmedString(190),
    supplier_name: optionalTrimmedString(190),
    complaint_reference: optionalTrimmedString(100),
    part_number: z.string().trim().min(1, 'Part number is required').max(100),
    part_description: optionalTrimmedString(255),
    batch_number: z.string().trim().min(1, 'Batch number is required').max(100),
    defect_category: optionalTrimmedString(100),
    defect_description: z.string().trim().min(1, 'Defect description is required').max(5000),
    rejected_quantity: z.coerce.number().int().min(0).default(0),
    inspected_quantity: z.preprocess(
      (val) => (val === '' || val === undefined ? null : val),
      z.coerce.number().int().nullable().optional()
    ),
    measurement_value: optionalNumber,
    measurement_unit: optionalTrimmedString(30),
    tolerance_min: optionalNumber,
    tolerance_max: optionalNumber,
    complaint_date: optionalDateString,
    response_deadline: optionalDateString,
    severity: z.enum(CASE_SEVERITIES).default('medium'),
    additional_notes: optionalTrimmedString(5000),
    intake_source: optionalTrimmedString(60),
    customer_contact_name: optionalTrimmedString(150),
    customer_contact_email: optionalTrimmedString(190),
    customer_contact_phone: optionalTrimmedString(60),
    shipment_reference: optionalTrimmedString(100)
  })
  .superRefine(applyCaseCrossFieldValidation);

export const updateCaseSchema = z
  .object({
    customer_name: optionalTrimmedString(190),
    supplier_name: optionalTrimmedString(190),
    complaint_reference: optionalTrimmedString(100),
    part_number: z.string().trim().min(1).max(100).optional(),
    part_description: optionalTrimmedString(255),
    batch_number: z.string().trim().min(1).max(100).optional(),
    defect_category: optionalTrimmedString(100),
    defect_description: z.string().trim().min(1).max(5000).optional(),
    rejected_quantity: z.coerce.number().int().min(0).optional(),
    inspected_quantity: z.preprocess(
      (val) => (val === '' || val === undefined ? null : val),
      z.coerce.number().int().nullable().optional()
    ),
    measurement_value: optionalNumber,
    measurement_unit: optionalTrimmedString(30),
    tolerance_min: optionalNumber,
    tolerance_max: optionalNumber,
    complaint_date: optionalDateString,
    response_deadline: optionalDateString,
    severity: z.enum(CASE_SEVERITIES).optional(),
    additional_notes: optionalTrimmedString(5000)
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  })
  .superRefine(applyCaseCrossFieldValidation);

export const assignCaseSchema = z.object({
  assigned_to: z.string().uuid('Invalid assignee user ID').nullable()
});

export const updateCaseStatusSchema = z.object({
  status: z.enum(VALID_CASE_STATUSES),
  reason: optionalTrimmedString(500)
});

export const listCasesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(VALID_CASE_STATUSES).optional(),
  severity: z.enum(CASE_SEVERITIES).optional(),
  customer: z.string().trim().max(100).optional(),
  supplier: z.string().trim().max(100).optional(),
  assigned_to: z.string().uuid().optional(),
  fromDate: optionalDateString,
  toDate: optionalDateString,
  sortBy: z.enum(['created_at', 'updated_at', 'severity', 'case_number', 'response_deadline']).default('created_at'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10)
});

export const rcaVersionParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format'),
  version: z.coerce.number().int().positive('Invalid RCA version number')
});

export const rcaCauseReviewParamSchema = z.object({
  id: z.string().uuid('Invalid case ID format'),
  version: z.coerce.number().int().positive('Invalid RCA version number'),
  causeId: z.string().uuid('Invalid cause candidate ID format')
});
