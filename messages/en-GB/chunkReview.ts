export const chunkReview = {
  page: {
    heading: "Chunk review",
    subheading: "Practise the Dutch phrases that are due for review today.",
    noDue: "No chunks are due for review right now — check back later.",
    backToDashboard: "Back to dashboard",
    cardsDue: "{count, plural, one{card due} other{cards due}}",
    acrossScenarios: "across {count, number} scenarios",
  },
  production: {
    prompt: "Translate into Dutch:",
    placeholder: "Type in Dutch…",
  },
  recognition: {
    prompt: "Do you know this phrase?",
    english: "English:",
  },
  button: {
    submit: "Submit",
    checking: "Checking…",
    iKnewIt: "I knew it",
    notSure: "Not sure / forgot",
    next: "Next →",
    backToDashboard: "Back to dashboard →",
  },
  grade: {
    "1": "Again — not quite",
    "2": "Hard — close!",
    "3": "Good",
    "4": "Easy",
  },
  feedback: {
    yourAnswer: "Your answer:",
    correct: "Correct:",
  },
  done: {
    heading: "Review complete",
    summary: "{count, plural, one{# card} other{# cards}} reviewed — next review dates have been scheduled.",
    good: "Good",
    hard: "Hard",
    again: "Again",
  },
  progress: "{n, number} / {m, number}",
} as const;
