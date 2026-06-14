// Canonical names for the `operation` column on the `billable_usage` table.
// Every writer and every reader MUST reference these constants so a string
// typo cannot silently disable cap enforcement (see review finding C-4).

export const BILLABLE_OPERATIONS = {
  RUBRIC_GRADING: "rubric_grading",
  CONVERSATION_GRADING: "conversation_grading",
  // Each audio turn in the Chat-Completions conversation mode.
  // Covers both TTS output (tutor speaks) and STT input (learner audio transcribed).
  CONVERSATION_TURN: "conversation_turn",
  // A single WebRTC Realtime session start.
  // Written at session creation time with a turns-based cost estimate.
  CONVERSATION_REALTIME_SESSION: "conversation_realtime_session",
  PRONUNCIATION: "pronunciation",
  FEEDBACK_EXPLAIN: "feedback_explain",
  TTS: "tts",
  // Standalone speech-to-text (OpenAI transcription) for the spoken-answer flow —
  // distinct from CONVERSATION_TURN, which bundles audio I/O.
  TRANSCRIPTION: "transcription",
  // Admin/CI batch sense-check scripts (scripts/sense-check-*.ts). These write
  // billable_usage rows with no user_id and are NEVER cap-enforced — they run
  // outside any learner request, so there is no user to cap. The constants exist
  // only so the `operation` column stays canonical and typo-proof for admin
  // reporting, like every other writer.
  SENSE_CHECK: "sense_check",
  SENSE_CHECK_SCENARIO: "sense_check_scenario",
} as const;

export type BillableOperation =
  (typeof BILLABLE_OPERATIONS)[keyof typeof BILLABLE_OPERATIONS];
