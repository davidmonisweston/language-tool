export const chunkReview = {
  page: {
    heading: "Phrase review",
    subheading: "Practise the Dutch phrases that are due for review today.",
    noDue: "No phrases are due for review right now — check back later.",
    backToDashboard: "Back to dashboard",
    cardsDue: "{count, plural, one{card due} other{cards due}}",
    acrossScenarios: "across {count, number} scenarios",
  },
  production: {
    prompt: "Translate into Dutch:",
    placeholder: "Type in Dutch…",
  },
  recognition: {
    prompt: "What does this mean? Say it to yourself first.",
    reveal: "Show meaning",
    retry: "Extra practice · {n, number} / {m, number}",
  },
  button: {
    submit: "Submit",
    checking: "Checking…",
    iKnewIt: "I knew it",
    notSure: "Practise again at the end",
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
    correct: "Model answer:",
    saveFailed: "We couldn’t save your answer. Please try again.",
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
