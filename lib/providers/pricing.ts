// Provider pricing tables for cost estimates written to billable_usage.
// All costs in GBP. Exchange rate used: 1 USD = 0.79 GBP (updated 2026-05-25).
// See docs/PRICING.md for provider pricing sources.

const USD_TO_GBP = 0.79;

// ── Anthropic ─────────────────────────────────────────────────────────────────

const ANTHROPIC_PRICES_USD_PER_M_TOKENS: Record<string, { input: number; output: number }> = {
  "claude-haiku-4-5-20251001": { input: 0.80, output: 4.00 },
  "claude-sonnet-4-6":         { input: 3.00, output: 15.00 },
  "claude-opus-4-7":           { input: 15.00, output: 75.00 },
  // Fallback for unknown model IDs
  _default:                    { input: 3.00, output: 15.00 },
};

export function computeAnthropicCost(model: string, inputTokens: number, outputTokens: number): number {
  const prices = ANTHROPIC_PRICES_USD_PER_M_TOKENS[model] ?? ANTHROPIC_PRICES_USD_PER_M_TOKENS._default;
  const usd = (inputTokens * prices.input + outputTokens * prices.output) / 1_000_000;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── Azure TTS ─────────────────────────────────────────────────────────────────

// Neural Standard TTS: $16 / 1M characters
const AZURE_TTS_USD_PER_M_CHARS = 16;

export function computeAzureTtsCost(charCount: number): number {
  const usd = (charCount * AZURE_TTS_USD_PER_M_CHARS) / 1_000_000;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── Azure Pronunciation Assessment ───────────────────────────────────────────

// S0 tier: $1 per audio-hour = ~£0.000219/second
const AZURE_PRONUNCIATION_GBP_PER_SECOND = (1 * USD_TO_GBP) / 3600;

export function computeAzurePronunciationCost(estimatedSeconds: number): number {
  return Math.round(estimatedSeconds * AZURE_PRONUNCIATION_GBP_PER_SECOND * 1_000_000) / 1_000_000;
}

// ── OpenAI ────────────────────────────────────────────────────────────────────

// gpt-4o-audio-preview (text tokens in multimodal context)
const OPENAI_PRICES_USD_PER_M_TOKENS: Record<string, { input: number; output: number }> = {
  "gpt-4o-audio-preview": { input: 2.50, output: 10.00 },
  _default:               { input: 2.50, output: 10.00 },
};

export function computeOpenAiCost(model: string, inputTokens: number, outputTokens: number): number {
  const prices = OPENAI_PRICES_USD_PER_M_TOKENS[model] ?? OPENAI_PRICES_USD_PER_M_TOKENS._default;
  const usd = (inputTokens * prices.input + outputTokens * prices.output) / 1_000_000;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── Token estimation helpers ──────────────────────────────────────────────────

/** Rough approximation: 1 token ≈ 4 characters for English/Dutch text. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Estimate audio duration in seconds from referenceText word count.
 * Assumes ~3 words/second average speaking rate.
 */
export function estimateAudioSeconds(referenceText: string): number {
  const wordCount = referenceText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / 3));
}
