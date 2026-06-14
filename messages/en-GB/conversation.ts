export const conversation = {
  score: {
    excellent: "Excellent",
    good: "Good",
    partial: "Partial",
    needsWork: "Needs work",
  },
  wordsToUse: {
    idle: "Try to use these words or phrases in the conversation:",
    active: "Words to use — light up when you say them:",
  },
  mic: {
    notAvailable: "Microphone access is not available in this browser. Try Chrome, Edge, or Safari on a desktop.",
    httpsRequired: "Microphone access requires HTTPS or localhost. Open this page on http://localhost or via an HTTPS URL.",
  },
  status: {
    live: "Live",
    connecting: "Connecting…",
    done: "Conversation complete",
  },
  tutor: {
    speaking: "Tutor speaking…",
    idle: "Tutor",
    label: "Tutor",
  },
  learner: {
    listening: "Listening…",
    yourTurn: "Your turn — speak when ready",
  },
  turn: "Turn {n, number} of {total, number}",
  defaultHint: "Probeer te antwoorden in het Nederlands — neem de tijd!",
  hint: {
    label: "Hint:",
  },
  button: {
    start: "Start conversation",
    getFeedback: "Get feedback",
    tryAgain: "Try again",
    continue: "Continue",
    skip: "Skip this conversation →",
  },
  grading: "Grading conversation…",
  feedback: {
    toImprove: "To improve:",
    messageGotThrough: "✓ Message got through",
    messageUnclear: "✗ Message unclear",
  },
  error: {
    realtimeError: "Realtime error",
    failedToStart: "Failed to start conversation",
    gradingFailed: "Grading failed",
  },
} as const;
