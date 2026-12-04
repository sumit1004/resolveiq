import { z } from 'zod';
import { AGENT_ERROR_CODES, AgentError } from '../agentErrors.js';

export const MAX_AI_OUTPUT_CHARS = 64000;

export const confidenceSchema = z.enum(['low', 'medium', 'high']);

export const sourceReferenceSchema = z.object({
  evidenceId: z.string().uuid().nullable().optional(),
  documentName: z.string().trim().min(1),
  location: z.string().trim().min(1)
});

export const baseAgentResultSchema = z.object({
  summary: z.string().trim().min(1),
  facts: z.array(z.string().trim().min(1)).default([]),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  missingInformation: z.array(z.string().trim().min(1)).default([]),
  confidence: confidenceSchema
});

/**
 * Extracts JSON from raw text or markdown code fences (```json ... ```).
 */
export function extractJsonFromText(rawText) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new AgentError('AI provider returned an empty response', {
      statusCode: 502,
      code: AGENT_ERROR_CODES.INVALID_AI_JSON,
      retryable: true
    });
  }

  const trimmed = rawText.trim();

  // 1. Direct JSON parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // Continue to fenced extraction
  }

  // 2. Markdown code fence extraction
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // Continue to brace extraction
    }
  }

  // 3. First JSON object/array boundary extraction
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Fall through to error
    }
  }

  throw new AgentError('AI provider output is not valid JSON', {
    statusCode: 502,
    code: AGENT_ERROR_CODES.INVALID_AI_JSON,
    retryable: true
  });
}

/**
 * Validates raw AI output against size limits, JSON syntax, and a Zod schema.
 * Never silently repairs or accepts malformed critical fields.
 */
export function validateStructuredOutput({
  rawText,
  schema,
  maxChars = MAX_AI_OUTPUT_CHARS
}) {
  if (typeof rawText === 'string' && rawText.length > maxChars) {
    throw new AgentError(`AI output exceeded maximum allowed size of ${maxChars} characters`, {
      statusCode: 502,
      code: AGENT_ERROR_CODES.AI_OUTPUT_TOO_LARGE,
      retryable: false
    });
  }

  const parsedJson = extractJsonFromText(rawText);
  const result = schema.safeParse(parsedJson);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'root',
      message: issue.message
    }));
    throw new AgentError('AI output failed schema validation', {
      statusCode: 502,
      code: AGENT_ERROR_CODES.AI_SCHEMA_VALIDATION_ERROR,
      details,
      retryable: true
    });
  }

  return result.data;
}

/**
 * Executes a provider call and validates its structured output with controlled retry
 * for recoverable JSON/schema errors.
 */
export async function executeWithStructuredRetry({
  providerCall,
  schema,
  maxRetries = 1,
  maxChars = MAX_AI_OUTPUT_CHARS
}) {
  let lastError = null;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let modelName = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    const response = await providerCall(attempt, lastError);
    totalInputTokens += Number(response?.usage?.inputTokens || 0);
    totalOutputTokens += Number(response?.usage?.outputTokens || 0);
    modelName = response?.modelName || modelName;

    try {
      const validated = validateStructuredOutput({
        rawText: response.text,
        schema,
        maxChars
      });
      return {
        data: validated,
        modelName,
        usage: {
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens
        }
      };
    } catch (error) {
      lastError = error;
      if (!error.retryable || attempt === maxRetries + 1) {
        throw error;
      }
    }
  }

  throw lastError;
}
