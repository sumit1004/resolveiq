import { GoogleGenAI } from '@google/genai';
import env from '../../config/env.js';
import { AGENT_ERROR_CODES, AgentError } from '../agentErrors.js';

function isConfiguredApiKey(apiKey) {
  return (
    typeof apiKey === 'string' &&
    apiKey.trim().length > 10 &&
    !apiKey.includes('replace_with') &&
    !apiKey.includes('replace_me')
  );
}

function sanitizeDiagnosticMessage(message, apiKey) {
  if (!message) return null;
  let text = String(message);
  if (typeof apiKey === 'string' && apiKey.trim()) {
    text = text.split(apiKey.trim()).join('[REDACTED]');
  }
  text = text.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
  text = text.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED]');
  return text;
}

export function categorizeProviderError(error) {
  if (error instanceof AgentError) {
    return error;
  }

  const status = error?.status || error?.statusCode || error?.code;
  const msg = String(error?.message || '').toLowerCase();

  if (error?.name === 'AbortError' || msg.includes('timeout') || msg.includes('timed out')) {
    return new AgentError('AI provider request timed out', {
      statusCode: 504,
      code: AGENT_ERROR_CODES.PROVIDER_TIMEOUT,
      retryable: true
    });
  }

  if (status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
    return new AgentError('AI provider rate limit exceeded. Please try again shortly.', {
      statusCode: 429,
      code: AGENT_ERROR_CODES.PROVIDER_RATE_LIMITED,
      retryable: true
    });
  }

  if (msg.includes('quota') || msg.includes('resource_exhausted')) {
    return new AgentError('AI provider quota exceeded', {
      statusCode: 429,
      code: AGENT_ERROR_CODES.PROVIDER_QUOTA_EXCEEDED,
      retryable: false
    });
  }

  if (status === 404 || msg.includes('model') && msg.includes('not found')) {
    return new AgentError('Configured AI model is unavailable', {
      statusCode: 502,
      code: AGENT_ERROR_CODES.PROVIDER_MODEL_UNAVAILABLE,
      retryable: false
    });
  }

  return new AgentError('AI provider request failed', {
    statusCode: 502,
    code: AGENT_ERROR_CODES.PROVIDER_ERROR,
    retryable: Number(status) >= 500
  });
}

export function createGeminiProvider({
  apiKey = env.GEMINI_API_KEY,
  defaultModel = env.GEMINI_MODEL,
  timeoutMs = env.AGENT_TIMEOUT_MS,
  maxOutputTokens = env.AGENT_MAX_OUTPUT_TOKENS,
  maxRetries = env.AGENT_MAX_RETRIES,
  clientFactory = (key) => new GoogleGenAI({ apiKey: key })
} = {}) {
  let cachedClient = null;

  function getClient() {
    if (!isConfiguredApiKey(apiKey)) {
      throw new AgentError('Gemini API key is not configured on the server', {
        statusCode: 503,
        code: AGENT_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        retryable: false
      });
    }
    if (!cachedClient) {
      cachedClient = clientFactory(apiKey.trim());
    }
    return cachedClient;
  }

  async function invokeOnce({
    prompt,
    systemInstruction,
    model = defaultModel,
    temperature = 0.1,
    outputTokensLimit = maxOutputTokens,
    requestTimeoutMs = timeoutMs,
    responseMimeType = 'application/json'
  }) {
    const client = getClient();
    const startTime = Date.now();

    let timeoutHandle = null;
    try {
      const callPromise = client.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          temperature,
          maxOutputTokens: outputTokensLimit,
          responseMimeType
        }
      });

      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          const timeoutErr = new Error(`Provider call timed out after ${requestTimeoutMs}ms`);
          timeoutErr.name = 'AbortError';
          reject(timeoutErr);
        }, requestTimeoutMs);
      });

      const response = await Promise.race([callPromise, timeoutPromise]);
      const text = typeof response?.text === 'string' ? response.text : '';
      const usageMetadata = response?.usageMetadata || {};

      return {
        text,
        modelName: model,
        usage: {
          inputTokens: Number(usageMetadata.promptTokenCount || 0),
          outputTokens: Number(usageMetadata.candidatesTokenCount || 0)
        },
        latencyMs: Date.now() - startTime
      };
    } catch (error) {
      const httpStatus = error?.status ?? error?.statusCode ?? null;
      const sdkErrorCode = error?.code ?? error?.error?.code ?? error?.error?.status ?? null;
      const sdkErrorMessage = sanitizeDiagnosticMessage(error?.message, apiKey);

      console.error(
        JSON.stringify({
          httpStatus,
          sdkErrorCode,
          sdkErrorMessage,
          model
        })
      );

      throw categorizeProviderError(error);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  return {
    isConfigured() {
      return isConfiguredApiKey(apiKey);
    },

    getDefaultModel() {
      return defaultModel;
    },

    async generateStructuredContent(options) {
      let lastError = null;
      const attempts = Math.max(1, maxRetries + 1);

      for (let attempt = 1; attempt <= attempts; attempt += 1) {
        try {
          return await invokeOnce(options);
        } catch (error) {
          lastError = error;
          if (!error.retryable || attempt === attempts) {
            throw error;
          }
          await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
        }
      }

      throw lastError;
    }
  };
}

export default createGeminiProvider();
