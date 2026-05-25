// Single source of truth for which AI model serves which role.
//
// Every adapter, route, and script MUST import from here rather than writing
// a literal model string. Model upgrades become a one-line change, and the
// `no_hardcoded_model_string` arch-check enforces the rule.
//
// Each constant reads an env var first so individual environments (preview,
// dev, staging) can pin or roll forward independently of code.

export const MODELS = {
  /** Anthropic model used for rubric grading, conversation grading, and feedback explanations. */
  anthropicGrading: process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001",

  /** OpenAI audio (Chat Completions) model used by getOpeningLine / submitLearnerTurn. */
  openaiAudio: process.env.OPENAI_AUDIO_MODEL ?? "gpt-4o-audio-preview",

  /** OpenAI Realtime API model used by the WebRTC live conversation. */
  openaiRealtime: process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2",

  /** OpenAI transcription model used by /api/transcribe and the realtime input. */
  openaiTranscription: process.env.OPENAI_TRANSCRIPTION_MODEL ?? "gpt-4o-transcribe",

  /** OpenAI conversational voice for the audio tutor (chat-completions audio). */
  openaiTutorVoice: process.env.OPENAI_TUTOR_VOICE ?? "nova",

  /** OpenAI Realtime voice for the live conversation. */
  openaiRealtimeVoice: process.env.OPENAI_REALTIME_VOICE ?? "coral",
} as const;

export type ModelRole = keyof typeof MODELS;
