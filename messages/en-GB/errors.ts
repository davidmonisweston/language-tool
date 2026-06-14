export const errors = {
  cap: {
    grading: "You’ve reached today’s AI feedback limit. Come back tomorrow.",
    pronunciation: "You’ve reached today’s pronunciation practice limit. Come back tomorrow.",
    conversation: "You’ve reached today’s conversation limit. Come back tomorrow.",
    costMonthly: "You’ve reached this month’s practice limit. It resets at the start of next month.",
  },
  ai: {
    unavailable: "Feedback is temporarily unavailable. You can continue, or come back to this step later.",
  },
  pronunciation: {
    unclear: "I couldn’t analyse the audio clearly. Try again in a quieter place, or continue with text practice.",
  },
  mic: {
    denied: "Pronunciation is unavailable in this browser. You can continue with writing practice.",
  },
  network: {
    generic: "Something went wrong. Please try again.",
  },
} as const;
