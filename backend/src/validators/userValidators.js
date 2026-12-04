import { z } from 'zod';
import { VALID_ROLES } from '../config/permissions.js';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid user ID format')
});

export const listUsersQuerySchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  role: z.enum(VALID_ROLES).optional(),
  search: z.string().trim().max(100).optional()
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(190),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  role: z.enum(VALID_ROLES, {
    errorMap: () => ({ message: `Role must be one of: ${VALID_ROLES.join(', ')}` })
  }),
  department: z.string().trim().max(100).nullable().optional(),
  designation: z.string().trim().max(120).nullable().optional()
});

export const updateUserSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(190).optional(),
    role: z
      .enum(VALID_ROLES, {
        errorMap: () => ({ message: `Role must be one of: ${VALID_ROLES.join(', ')}` })
      })
      .optional(),
    department: z.string().trim().max(100).nullable().optional(),
    designation: z.string().trim().max(120).nullable().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended'])
});
