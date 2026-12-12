// Single source of truth for which AI model serves which role.
//
// Every adapter, route, and script MUST import from here rather than writing
// a literal model string. Model upgrades become a one-line change, and the
// `no_hardcoded_model_string` arch-check enforces the rule.
//
// Each constant reads an env var first so individual environments (preview,
// dev, staging) can pin or roll forward independently of code.

export const MODELS = {
  /** Anthropic model used for rubric and conversation grading. */
  anthropicGrading: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",

  anthropicFeedback: process.env.ANTHROPIC_FEEDBACK_MODEL ?? "claude-sonnet-5-5",

  /** OpenAI audio (Chat Completions) model used by getOpeningLine / submitLearnerTurn. */
  openaiAudio: process.env.OPENAI_AUDIO_MODEL ?? "gpt-audio-1.5",

  /** OpenAI Realtime API model used by the WebRTC live conversation. */
  openaiRealtime: process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2.1",

  /** OpenAI transcription model used by /api/transcribe. */
  openaiTranscription: process.env.OPENAI_TRANSCRIPTION_MODEL ?? "gpt-transcribe",
  openaiLiveTranscription: process.env.OPENAI_LIVE_TRANSCRIPTION_MODEL ?? "gpt-live-transcribe",

  /** OpenAI conversational voice for the audio tutor (chat-completions audio). */
  openaiTutorVoice: process.env.OPENAI_TUTOR_VOICE ?? "nova",

  /** OpenAI Realtime voice for the live conversation. */
  openaiRealtimeVoice: process.env.OPENAI_REALTIME_VOICE ?? "coral",
} as const;

export type ModelRole = keyof typeof MODELS;
