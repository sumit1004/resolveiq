import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

// Load .env from monorepo root first, then backend/.env if present
const rootEnvPath = path.join(ROOT_DIR, '.env');
const backendEnvPath = path.resolve(__dirname, '../../.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
}

const PLACEHOLDER_TOKENS = ['replace_with', 'replace_me', 'changeme', 'dev-secret', 'example'];

function isPlaceholder(value) {
  const lower = String(value || '').trim().toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => lower.includes(token));
}

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL'),
  PUBLIC_APP_URL: z.string().url('PUBLIC_APP_URL must be a valid URL').optional(),
  ALLOWED_ORIGINS: z.string().optional().default(''),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),
  ALLOW_INSECURE_HTTP: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),

  DB_HOST: z.string().min(1, 'DB_HOST is required'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1, 'DB_USER is required'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD is required'),
  DB_NAME: z.string().min(1, 'DB_NAME is required'),
  DB_POOL_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),

  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters'),
  STORAGE_PATH: z.string().min(1, 'STORAGE_PATH is required'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(10),

  // Gemini AI Provider & Agent Execution Controls (Backend-only)
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(25).default(8),
  AGENT_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(50).default(12),
  AGENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  AGENT_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(16384).default(2048),
  AGENT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

  // Outbound Email Delivery (Resend)
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().trim().min(1).default('ResolveIQ <onboarding@resend.dev>')
});

/**
 * Validates raw environment variables and enforces strict production safeguards.
 * Never returns or logs raw secret values in error messages.
 */
export function validateEnv(rawEnv = process.env) {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    return { ok: false, errors };
  }

  const data = parsed.data;
  const prodErrors = [];

  if (data.NODE_ENV === 'production') {
    if (data.SESSION_SECRET.length < 32 || isPlaceholder(data.SESSION_SECRET)) {
      prodErrors.push('SESSION_SECRET: must be at least 32 non-placeholder characters in production');
    }
    if (isPlaceholder(data.DB_PASSWORD)) {
      prodErrors.push('DB_PASSWORD: placeholder password is not permitted in production');
    }
    if (!data.GEMINI_API_KEY || data.GEMINI_API_KEY.trim().length <= 10 || isPlaceholder(data.GEMINI_API_KEY)) {
      prodErrors.push('GEMINI_API_KEY: valid non-placeholder API key is required in production');
    }
    if (!data.ALLOW_INSECURE_HTTP) {
      if (!data.FRONTEND_URL.startsWith('https://')) {
        prodErrors.push('FRONTEND_URL: must use https:// in production');
      }
      if (data.PUBLIC_APP_URL && !data.PUBLIC_APP_URL.startsWith('https://')) {
        prodErrors.push('PUBLIC_APP_URL: must use https:// in production');
      }
    }
  }

  if (prodErrors.length > 0) {
    return { ok: false, errors: prodErrors };
  }

  const publicAppUrl = data.PUBLIC_APP_URL || data.FRONTEND_URL;
  const allowedOriginsList = [
    data.FRONTEND_URL,
    publicAppUrl,
    ...String(data.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  ];
  const ALLOWED_ORIGINS_LIST = [...new Set(allowedOriginsList)];

  const resolvedStoragePath = path.isAbsolute(data.STORAGE_PATH)
    ? data.STORAGE_PATH
    : path.resolve(ROOT_DIR, data.STORAGE_PATH);

  return {
    ok: true,
    value: {
      ...data,
      PUBLIC_APP_URL: publicAppUrl,
      ALLOWED_ORIGINS_LIST,
      ROOT_DIR,
      RESOLVED_STORAGE_PATH: resolvedStoragePath
    }
  };
}

const validated = validateEnv(process.env);
if (!validated.ok) {
  const formattedErrors = validated.errors.map((err) => `  - ${err}`).join('\n');
  console.error('❌ Environment configuration validation failed:\n' + formattedErrors);
  process.exit(1);
}

export const env = validated.value;
export default env;
