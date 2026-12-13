# Provider Pricing

Cost estimates stored in `billable_usage` are computed from the tables below.
All GBP figures use an exchange rate of **1 USD = 0.79 GBP** as of **2026-05-25**.

Update this file and `lib/providers/pricing.ts` whenever provider pricing changes.
Search git history for the previous values to backfill any gap in the `billable_usage` table.

---

## Anthropic

| Model | Input (USD/M tokens) | Output (USD/M tokens) |
|---|---|---|
| claude-haiku-5-5 (standard prompts) | $0.10 | $0.50 |
| claude-sonnet-5-5 | $2.00 | $10.00 |
| claude-sonnet-4-6 | $3.00 | $15.00 |
| claude-opus-4-7 | $15.00 | $75.00 |

[Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) checked 12 December 2026. Haiku handles structured grading. Sonnet grades reading-comprehension answers (they need inference from the text), replies to reflections and answers learner questions. Grading and follow-up answers are billed at the model that handled them, using reported token counts where available.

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
| gpt-audio-1.5 text | $2.50 | $10.00 |
| gpt-audio-1.5 audio | $32.00 | $64.00 |
| gpt-realtime-2.1 text | $4.00 | $24.00 |
| gpt-realtime-2.1 audio | $32.00 | $64.00 |

[Audio](https://developers.openai.com/api/docs/models/gpt-audio-1.5) and [Realtime](https://developers.openai.com/api/docs/models/gpt-realtime-2.1) rates checked 12 December 2026. [Completed recordings](https://developers.openai.com/api/docs/models/gpt-transcribe) cost $0.0045 per minute and [live transcription](https://developers.openai.com/api/docs/models/gpt-live-transcribe) costs $0.017 per minute. Live transcription duration is estimated from audio tokens and may include repeated context.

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
