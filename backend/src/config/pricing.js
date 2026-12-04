/**
 * Centralized, configurable model pricing (USD per 1M tokens).
 * All calculated costs are ESTIMATES for operational visibility only.
 */
export const MODEL_PRICING_PER_1M_TOKENS = Object.freeze({
  'gemini-3.5-flash-lite': { inputUsd: 0.3, outputUsd: 2.5 },
  'gemini-2.5-flash': { inputUsd: 0.15, outputUsd: 0.6 },
  'gemini-2.5-pro': { inputUsd: 1.25, outputUsd: 5.0 },
  'gemini-2.0-flash': { inputUsd: 0.1, outputUsd: 0.4 }
});

export function estimateModelCost({ modelName, inputTokens = 0, outputTokens = 0 }) {
  const pricing = MODEL_PRICING_PER_1M_TOKENS[modelName];
  if (!pricing) {
    return {
      estimatedCostUsd: null,
      isEstimate: true,
      pricingAvailable: false
    };
  }

  const inCost = (Number(inputTokens || 0) / 1_000_000) * pricing.inputUsd;
  const outCost = (Number(outputTokens || 0) / 1_000_000) * pricing.outputUsd;
  const total = Number((inCost + outCost).toFixed(6));

  return {
    estimatedCostUsd: total,
    isEstimate: true,
    pricingAvailable: true
  };
}
