export const dashboard = {
  greeting: "Goedendag! 👋",
  tagline: "Keep up your Dutch practice — consistency beats intensity.",
  startNextLesson: "Start next lesson",
  continueLesson: {
    heading: "Resume where you left off",
    button: "Continue →",
    stepLabel: "Step",
  },
  dueReviews: {
    // ICU plural — replaces the old itemSingular/itemPlural pair chosen by a JSX ternary.
    heading: "{count, plural, one{# item due for review} other{# items due for review}}",
    more: "+{count, number} more",
    body: "Your next session will include a spaced review of recently learned vocabulary.",
    button: "Start review →",
  },
  stat: {
    lessons: "Lessons done",
    reviews: "Due reviews",
    focus: "Focus",
  },
  canDo: {
    heading: "Can-do progress",
    mapButton: "Map →",
  },
  mastery: {
    notStarted: "Not started",
    inProgress: "In progress",
    secure: "✓ Secure",
  },
  skillBalance: {
    heading: "Skill balance",
    lessonsUnit: "lessons",
  },
  recentAttempts: {
    heading: "Recent attempts",
    queueButton: "Review queue →",
    correct: "✓ Correct",
    notYet: "Not yet right",
    issuePrefix: "Issue:",
  },
  bandBanner: {
    levelUp: "Level up —",
    body: "You completed all lessons in your previous band. New content is now unlocked.",
  },
  practiceRoom: {
    chunkHeading: "Phrase review",
    body: "Recall individual Dutch phrases with flashcards.",
    chunkButton: "Review phrases →",
    scenarioHeading: "Practice Room · Scenarios",
    scenarioBody: "Try a conversation at work, at the GP or over dinner.",
    openButton: "Choose a scenario →",
  },
  recommended: {
    heading: "Recommended next",
    startButton: "Start →",
    srsReview: "Spaced review — reinforce what you’ve learned",
    repairDrill: "Drill a specific grammar point you’re working on",
    scenarioContinue: "Continue your current scenario",
    transferTask: "Apply a skill you've mastered in a new context",
    freeProduction: "Open practice — respond naturally",
  },
  skill: {
    reading: "Reading",
    listening: "Listening",
    speaking: "Speaking",
    writing: "Writing",
  },
} as const;
