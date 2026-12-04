import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const shouldRunLive =
  process.env.RUN_LIVE_GEMINI_TEST === 'true' &&
  Boolean(process.env.GEMINI_API_KEY) &&
  !process.env.GEMINI_API_KEY.includes('replace_with');

describe('Optional Live Gemini Provider Integration', { skip: !shouldRunLive }, () => {
  it('verifies configured model, structured JSON, and Phase 2/3 schemas with synthetic data', async () => {
    const { createGeminiProvider } = await import('../src/agents/providers/geminiProvider.js');
    const { validateStructuredOutput, baseAgentResultSchema } = await import(
      '../src/agents/schemas/commonSchemas.js'
    );
    const { rcaOutputSchema } = await import('../src/agents/schemas/rcaSchemas.js');

    const provider = createGeminiProvider();
    assert.equal(provider.isConfigured(), true);

    const baseRes = await provider.generateStructuredContent({
      systemInstruction:
        'Respond ONLY with JSON matching {"summary": string, "facts": string[], "assumptions": string[], "missingInformation": string[], "confidence": "low"|"medium"|"high"}.',
      prompt: 'Synthetic test: Part MB-204 Batch B-204 bore measured 10.24 mm vs tolerance 9.90-10.10 mm.'
    });

    const parsedBase = validateStructuredOutput({ rawText: baseRes.text, schema: baseAgentResultSchema });
    assert.ok(parsedBase.summary.length > 0);
    assert.ok(baseRes.modelName.length > 0);

    const rcaRes = await provider.generateStructuredContent({
      systemInstruction:
        'Respond ONLY with JSON matching {"analysisStatus":"insufficient_evidence","problemStatement":string,"summary":string,"overallConfidence":"low","observedFacts":string[],"assumptions":string[],"missingInformation":string[],"causalPaths":[],"fiveWhys":[],"fishbone":{"Man":[],"Machine":[],"Method":[],"Material":[],"Measurement":[],"Environment":[]},"occurrenceCauses":[],"escapeCauses":[]}.',
      prompt: 'Synthetic insufficient-evidence RCA check for Part MB-204 with no inspection logs.'
    });

    const parsedRca = validateStructuredOutput({ rawText: rcaRes.text, schema: rcaOutputSchema });
    assert.equal(parsedRca.analysisStatus, 'insufficient_evidence');

    console.log(
      JSON.stringify({
        event: 'LIVE_GEMINI_SMOKE_TEST',
        status: 'PASSED',
        model: baseRes.modelName,
        latencyMs: baseRes.latencyMs + rcaRes.latencyMs,
        usage: {
          inputTokens: (baseRes.usage?.inputTokens || 0) + (rcaRes.usage?.inputTokens || 0),
          outputTokens: (baseRes.usage?.outputTokens || 0) + (rcaRes.usage?.outputTokens || 0)
        }
      })
    );
  });
});
