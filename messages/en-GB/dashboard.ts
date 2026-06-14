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
    issuePrefix: "Issue:",
  },
  bandBanner: {
    levelUp: "Level up —",
    body: "You completed all lessons in your previous band. New content is now unlocked.",
  },
  practiceRoom: {
    chunkHeading: "Practice Room",
    body: "Scenario-based chunk practice and spaced review.",
    chunkButton: "Chunk review →",
    scenarioHeading: "Practice Room",
    scenarioBody: "Scenario-based conversations — respond naturally, get targeted feedback.",
    openButton: "Open →",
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
