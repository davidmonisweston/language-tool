# Provider Pricing

Cost estimates stored in `billable_usage` are computed from the tables below.
All GBP figures use an exchange rate of **1 USD = 0.79 GBP** as of **2026-05-25**.

Update this file and `lib/providers/pricing.ts` whenever provider pricing changes.
Search git history for the previous values to backfill any gap in the `billable_usage` table.

---

## Anthropic

| Model | Input (USD/M tokens) | Output (USD/M tokens) |
|---|---|---|
| claude-haiku-4-5-20251001 | $0.80 | $4.00 |
| claude-sonnet-4-6 | $3.00 | $15.00 |
| claude-opus-4-7 | $15.00 | $75.00 |

Source: https://www.anthropic.com/pricing (API)

**Token estimation:** token counts are estimated as `text.length / 4` characters per token,
and output tokens are capped at the API `max_tokens` parameter value.
Exact token counts are available from the `usage` field in the Anthropic API response
and may be captured in a future improvement.

---

## Azure Speech

| Service | Rate |
|---|---|
| Neural TTS | $16 / 1M characters synthesised |
| Pronunciation Assessment | $1 / hour of audio assessed (S0 tier) |

Source: https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/

**Pronunciation duration estimation:** audio duration is estimated from the reference text
at ~3 words per second speaking rate. Actual audio duration may differ.

---

## OpenAI

| Model | Input (USD/M tokens) | Output (USD/M tokens) |
|---|---|---|
| gpt-4o-audio-preview | $2.50 | $10.00 |

Source: https://openai.com/api/pricing/

Used for: conversation grading (falls back to Anthropic if no OpenAI key configured).

---

## Usage caps

Defaults enforced in `lib/limits.ts`:

| Cap | Default |
|---|---|
| Rubric grading per day | 25 calls |
| Pronunciation assessment per day | 50 calls |
| Conversation grading per day | 10 calls |
| Monthly cost ceiling | £5.00 |

Per-cohort overrides: set `organisation_configs.settings.caps` (jsonb) to override defaults.
