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

// ── OpenAI text models ────────────────────────────────────────────────────────

const OPENAI_TEXT_PRICES_USD_PER_M: Record<string, { input: number; output: number }> = {
  "gpt-4o-audio-preview": { input: 2.50, output: 10.00 },
  _default:               { input: 2.50, output: 10.00 },
};

export function computeOpenAiCost(model: string, inputTokens: number, outputTokens: number): number {
  const prices = OPENAI_TEXT_PRICES_USD_PER_M[model] ?? OPENAI_TEXT_PRICES_USD_PER_M._default;
  const usd = (inputTokens * prices.input + outputTokens * prices.output) / 1_000_000;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── OpenAI audio models (gpt-4o-audio-preview) ────────────────────────────────
//
// Audio tokens are priced separately from text tokens. The OpenAI API returns
// prompt_tokens_details.audio_tokens and completion_tokens_details.audio_tokens
// in the usage object. Use actual counts when available, estimates otherwise.
//
// Pricing (USD per 1M tokens):
//   Text input:  $2.50   Audio input:  $100.00
//   Text output: $10.00  Audio output: $200.00

export function computeOpenAiAudioCost(
  textInputTokens: number,
  audioInputTokens: number,
  textOutputTokens: number,
  audioOutputTokens: number,
): number {
  const usd =
    (textInputTokens  *   2.50 +
     audioInputTokens * 100.00 +
     textOutputTokens *  10.00 +
     audioOutputTokens * 200.00) / 1_000_000;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── OpenAI transcription (gpt-4o-transcribe) ──────────────────────────────────
//
// Standalone speech-to-text via /v1/audio/transcriptions. gpt-4o-transcribe is
// token-metered (audio input + text output), NOT a flat per-minute rate
// ($0.006/min is whisper-1). We can't compute exact tokens server-side, so we
// apply a deliberately HIGH flat per-minute rate as a conservative cost CEILING
// for the monthly cap — over-estimating is the safe direction. Not billing-accurate.
const OPENAI_TRANSCRIBE_USD_PER_MINUTE = 0.012;

export function computeOpenAiTranscriptionCost(audioSeconds: number): number {
  const usd = (Math.max(0, audioSeconds) / 60) * OPENAI_TRANSCRIBE_USD_PER_MINUTE;
  return Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000;
}

// ── OpenAI Realtime API ───────────────────────────────────────────────────────
//
// Pricing (USD per 1M tokens) — verified 2026-05-26:
//
//   gpt-realtime-1.5 / gpt-realtime-2:
//     Text input: $4.00  Audio input: $32.00
//     Text output: $24.00  Audio output: $64.00
//     Audio token rates: 10 tokens/s input (1/100ms), 20 tokens/s output (1/50ms)
//
//   gpt-realtime-mini:
//     All tokens (text and audio): $0.60 input / $2.40 output per 1M
//     No separate audio token rate — same pricing for all modalities.
//
// We record an estimate at session-start using the configured `turns` count.
// Assumes ~5 seconds of learner audio and ~5 seconds of tutor audio per turn.

const REALTIME_INPUT_TOKENS_PER_SECOND  = 10; // 1 token per 100 ms (full models)
const REALTIME_OUTPUT_TOKENS_PER_SECOND = 20; // 1 token per 50 ms  (full models)
const REALTIME_SECONDS_PER_TURN = 5;
// Conservative text-output estimate: the tutor's spoken audio also bills as
// output TEXT tokens (the transcript). ~4 text tokens/sec of speech, rounded up.
// Included so the pre-session cap gate does not systematically under-count.
const REALTIME_TEXT_OUTPUT_TOKENS_PER_SECOND = 4;

type RealtimePrices = {
  textInputUsd: number;
  audioInputUsd: number;
  textOutputUsd: number;
  audioOutputUsd: number;
  inputTokensPerSecond: number;
  outputTokensPerSecond: number;
};

const REALTIME_PRICES: Record<string, RealtimePrices> = {
  "gpt-realtime-mini": {
    textInputUsd: 0.60,  audioInputUsd: 0.60,
    textOutputUsd: 2.40, audioOutputUsd: 2.40,
    inputTokensPerSecond: 10, outputTokensPerSecond: 20,
  },
  _default: {
    textInputUsd: 4.00,  audioInputUsd: 32.00,
    textOutputUsd: 24.00, audioOutputUsd: 64.00,
    inputTokensPerSecond: REALTIME_INPUT_TOKENS_PER_SECOND,
    outputTokensPerSecond: REALTIME_OUTPUT_TOKENS_PER_SECOND,
  },
};

export type RealtimeSessionEstimate = {
  costEstimateGbp: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
};

export function estimateOpenAiRealtimeSession(
  turns: number,
  instructionsChars: number,
  model: string,
): RealtimeSessionEstimate {
  const p = REALTIME_PRICES[model] ?? REALTIME_PRICES._default;
  const audioInputTokens  = turns * REALTIME_SECONDS_PER_TURN * p.inputTokensPerSecond;
  const audioOutputTokens = turns * REALTIME_SECONDS_PER_TURN * p.outputTokensPerSecond;
  const textOutputTokens  = turns * REALTIME_SECONDS_PER_TURN * REALTIME_TEXT_OUTPUT_TOKENS_PER_SECOND;
  const textInputTokens   = Math.ceil(instructionsChars / 4);
  const totalInputTokens  = textInputTokens + audioInputTokens;
  const usd =
    (textInputTokens   * p.textInputUsd   +
     audioInputTokens  * p.audioInputUsd  +
     textOutputTokens  * p.textOutputUsd  +
     audioOutputTokens * p.audioOutputUsd) / 1_000_000;
  return {
    costEstimateGbp: Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000,
    estimatedInputTokens: totalInputTokens,
    estimatedOutputTokens: audioOutputTokens + textOutputTokens,
  };
}

/** Actual token breakdown reported by the Realtime API (response.done usage). */
export type RealtimeActualUsage = {
  inputTextTokens: number;
  inputAudioTokens: number;
  outputTextTokens: number;
  outputAudioTokens: number;
};

/**
 * Cost from the ACTUAL per-modality token counts the Realtime API reports on
 * each response.done. Used to reconcile the session-start estimate once the
 * conversation has ended (the estimate uses configured turns; this uses truth).
 * Unlike the estimate, this correctly charges text-output tokens too.
 */
export function computeOpenAiRealtimeCost(
  usage: RealtimeActualUsage,
  model: string,
): { costEstimateGbp: number; inputTokens: number; outputTokens: number } {
  const p = REALTIME_PRICES[model] ?? REALTIME_PRICES._default;
  const usd =
    (usage.inputTextTokens   * p.textInputUsd   +
     usage.inputAudioTokens  * p.audioInputUsd  +
     usage.outputTextTokens  * p.textOutputUsd  +
     usage.outputAudioTokens * p.audioOutputUsd) / 1_000_000;
  return {
    costEstimateGbp: Math.round(usd * USD_TO_GBP * 1_000_000) / 1_000_000,
    inputTokens: usage.inputTextTokens + usage.inputAudioTokens,
    outputTokens: usage.outputTextTokens + usage.outputAudioTokens,
  };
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

/**
 * Estimate audio input token count from a WAV base64 payload.
 * WAV 16kHz 16-bit mono = 32 000 bytes/s raw; base64 adds 4/3 overhead.
 * gpt-4o-audio-preview input audio: 1 token per 100 ms = 10 tokens/second.
 */
export function estimateAudioTokensFromBase64(base64: string): number {
  const rawBase64 = base64.includes(",") ? base64.split(",")[1] : base64;
  const rawBytes = rawBase64.length * 0.75;
  const seconds = rawBytes / 32_000;
  return Math.ceil(seconds * 10); // 10 tokens/second for audio input
}
