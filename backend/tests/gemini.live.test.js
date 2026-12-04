import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const shouldRunLive =
  process.env.RUN_LIVE_GEMINI_TEST === 'true' &&
  Boolean(process.env.GEMINI_API_KEY) &&
  !process.env.GEMINI_API_KEY.includes('replace_with');

describe('Optional Live Gemini Provider Integration', { skip: !shouldRunLive }, () => {
  it('calls configured Gemini model and validates structured JSON response', async () => {
    const { createGeminiProvider } = await import('../src/agents/providers/geminiProvider.js');
    const { validateStructuredOutput, baseAgentResultSchema } = await import(
      '../src/agents/schemas/commonSchemas.js'
    );

    const provider = createGeminiProvider();
    const response = await provider.generateStructuredContent({
      systemInstruction:
        'Respond ONLY with JSON matching {"summary": string, "facts": string[], "assumptions": string[], "missingInformation": string[], "confidence": "low"|"medium"|"high"}.',
      prompt: 'Summarize: Part MB-204 bore measured 10.24 mm vs tolerance 9.90-10.10 mm.'
    });

    const parsed = validateStructuredOutput({
      rawText: response.text,
      schema: baseAgentResultSchema
    });
    assert.ok(parsed.summary.length > 0);
  });
});
