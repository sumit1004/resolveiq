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

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL'),
  DB_HOST: z.string().min(1, 'DB_HOST is required'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1, 'DB_USER is required'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD is required'),
  DB_NAME: z.string().min(1, 'DB_NAME is required'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters'),
  STORAGE_PATH: z.string().min(1, 'STORAGE_PATH is required'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(10),

  // Gemini AI Provider & Agent Execution Controls (Backend-only)
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(25).default(8),
  AGENT_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(50).default(12),
  AGENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  AGENT_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(16384).default(2048),
  AGENT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formattedErrors = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');

  console.error('❌ Environment configuration validation failed:\n' + formattedErrors);
  process.exit(1);
}

const resolvedStoragePath = path.isAbsolute(parsed.data.STORAGE_PATH)
  ? parsed.data.STORAGE_PATH
  : path.resolve(ROOT_DIR, parsed.data.STORAGE_PATH);

export const env = {
  ...parsed.data,
  ROOT_DIR,
  RESOLVED_STORAGE_PATH: resolvedStoragePath
};

export default env;
