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
} as const;
