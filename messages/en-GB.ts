// UI strings for en-GB locale.
// Keys use dot-notation namespaced by feature area.
// Formatting with dynamic values stays in the call site (template literals over the resolved string).

export const messages = {
  // ── Auth ─────────────────────────────────────────────────────────────────
  "auth.signIn.heading": "Sign in to continue your practice.",
  "auth.signIn.emailLabel": "Email address",
  "auth.signIn.emailSent": "Check your email — we sent you a sign-in link.",
  "auth.signIn.submitIdle": "Send sign-in link",
  "auth.signIn.submitPending": "Sending…",
  "auth.signIn.noAccount": "No account yet?",
  "auth.signIn.createAccountLink": "Create one",
  "auth.signUp.heading": "Create a free account to start practising Dutch.",
  "auth.signUp.emailSent": "Check your email — we sent you a link to activate your account.",
  "auth.signUp.submitIdle": "Create account",
  "auth.signUp.submitPending": "Sending…",
  "auth.signUp.alreadyAccount": "Already have an account?",
  "auth.signUp.signInLink": "Sign in",

  // ── Onboarding ────────────────────────────────────────────────────────────
  "onboarding.subheading": "Before you start, please review and confirm the following:",
  "onboarding.requiredSection": "Required",
  "onboarding.optionalSection": "Optional",
  "onboarding.termsLabel": "I agree to the",
  "onboarding.termsLink": "Terms of Use",
  "onboarding.privacyLabel": "I have read the",
  "onboarding.privacyLink": "Privacy Policy",
  "onboarding.aiProcessingLabel": "I consent to AI processing my written Dutch exercises to generate personalised feedback.",
  "onboarding.aiProcessingLink": "Learn more",
  "onboarding.speechProcessingLabel": "I consent to pronunciation audio recordings being stored temporarily (30 days) for assessment.",
  "onboarding.researchLabel": "I consent to my anonymised learning data being used to improve Dutch language education research.",
  "onboarding.marketingLabel": "I’d like to receive occasional product updates and tips by email.",
  "onboarding.submitPending": "Saving…",

  // ── Navigation ────────────────────────────────────────────────────────────
  "nav.home": "Home",
  "nav.learn": "Learn",
  "nav.review": "Review",
  "nav.progress": "Progress",
  "nav.settings": "Settings",

  // ── Dashboard ─────────────────────────────────────────────────────────────
  "dashboard.greeting": "Goedendag! 👋",
  "dashboard.tagline": "Keep up your Dutch practice — consistency beats intensity.",
  "dashboard.continueLesson.heading": "Resume where you left off",
  "dashboard.continueLesson.body": "You have an active lesson in progress.",
  "dashboard.continueLesson.button": "Continue →",
  "dashboard.dueReviews.body": "Your next session will include a spaced review of recently learned vocabulary.",
  "dashboard.dueReviews.button": "Start review →",
  "dashboard.stat.lessons": "Lessons done",
  "dashboard.stat.reviews": "Due reviews",
  "dashboard.stat.focus": "Focus",
  "dashboard.canDo.heading": "Can-do progress",
  "dashboard.canDo.mapButton": "Map →",
  "dashboard.mastery.notStarted": "Not started",
  "dashboard.mastery.inProgress": "In progress",
  "dashboard.mastery.secure": "✓ Secure",
  "dashboard.skillBalance.heading": "Skill balance",
  "dashboard.skillBalance.lessonsUnit": "lessons",
  "dashboard.recentAttempts.heading": "Recent attempts",
  "dashboard.recentAttempts.queueButton": "Review queue →",
  "dashboard.recentAttempts.correct": "✓ Correct",
  "dashboard.recentAttempts.issuePrefix": "Issue:",
  "dashboard.startNextLesson": "Start next lesson",
  "dashboard.bandBanner.levelUp": "Level up —",
  "dashboard.bandBanner.body": "You completed all lessons in your previous band. New content is now unlocked.",
  "dashboard.continueLesson.stepLabel": "Step",
  "dashboard.dueReviews.itemSingular": "item due for review",
  "dashboard.dueReviews.itemPlural": "items due for review",
  "dashboard.dueReviews.moreSuffix": "more",
  "dashboard.practiceRoom.heading": "Practice Room",
  "dashboard.practiceRoom.body": "Scenario-based chunk practice and spaced review.",
  "dashboard.practiceRoom.chunkButton": "Chunk review →",
  "dashboard.practiceRoom.scenarioBody": "Scenario-based conversations — respond naturally, get targeted feedback.",
  "dashboard.practiceRoom.openButton": "Open →",
  "dashboard.recommended.heading": "Recommended next",
  "dashboard.recommended.startButton": "Start →",
  "dashboard.recommended.srsReview": "Spaced review — reinforce what you've learned",
  "dashboard.recommended.repairDrill": "Drill a specific grammar point you're working on",
  "dashboard.recommended.scenarioContinue": "Continue your current scenario",
  "dashboard.recommended.transferTask": "Apply a skill you've mastered in a new context",
  "dashboard.recommended.freeProduction": "Open practice — respond naturally",
  "dashboard.skill.reading": "Reading",
  "dashboard.skill.listening": "Listening",
  "dashboard.skill.speaking": "Speaking",
  "dashboard.skill.writing": "Writing",
  "common.starting": "Starting…",
  "common.startError": "Couldn’t start. Please try again.",

  // ── Progress map ──────────────────────────────────────────────────────────
  "progress.pill": "Progress Map",
  "progress.heading": "Your Dutch journey",
  "progress.subheading": "Complete all lessons in a band to unlock the next level. B1 unlocks after A2 is complete.",
  "progress.locked": "🔒 Locked",
  "progress.lessonsSection": "Lessons",
  "progress.startLabel": "Start",
  "progress.revisitLabel": "Revisit",

  // ── Review queue ──────────────────────────────────────────────────────────
  "reviews.pill": "Review Queue",
  "reviews.heading": "Due, failed, and mixed review items",
  "reviews.subheading": "Overdue items outrank new content, and failed items return sooner than successful ones.",

  // ── Placement ─────────────────────────────────────────────────────────────
  "placement.pill": "Placement",
  "placement.heading": "Calibrate the learner model",
  "placement.subheading": "Collect goals, Duolingo status, and 3 diagnostic tasks, then assign Intro, A1 Review, A2 Consolidation, or B1 Bridge.",

  // ── Settings ──────────────────────────────────────────────────────────────
  "settings.heading": "Settings",
  "settings.saveIdle": "Save changes",
  "settings.savePending": "Saving…",
  "settings.deleteIdle": "Delete my data",
  "settings.deletePending": "Submitting…",

  // ── Lesson player ─────────────────────────────────────────────────────────
  "lesson.unitPreview.pill": "Unit preview",
  "lesson.unitPreview.heading": "What this unit is doing",
  "lesson.unitPreview.revises": "Revises",
  "lesson.unitPreview.practises": "Practises",
  "lesson.unitPreview.introduces": "Introduces",
  "lesson.unitPreview.buildsFrom": "Builds from",
  "lesson.unitPreview.preparesFor": "Prepares for",
  "lesson.unitPreview.taskLanguage": "Task language",

  // ── Conversation player ───────────────────────────────────────────────────
  "conversation.score.excellent": "Excellent",
  "conversation.score.good": "Good",
  "conversation.score.partial": "Partial",
  "conversation.score.needsWork": "Needs work",
  "conversation.wordsToUse.idle": "Try to use these words or phrases in the conversation:",
  "conversation.wordsToUse.active": "Words to use — light up when you say them:",
  "conversation.mic.notAvailable": "Microphone access is not available in this browser. Try Chrome, Edge, or Safari on a desktop.",
  "conversation.mic.httpsRequired": "Microphone access requires HTTPS or localhost. Open this page on http://localhost or via an HTTPS URL.",

  // ── Error messages ────────────────────────────────────────────────────────
  "error.cap.grading": "You’ve reached today’s AI feedback limit. Come back tomorrow.",
  "error.cap.pronunciation": "You’ve reached today’s pronunciation practice limit. Come back tomorrow.",
  "error.cap.conversation": "You’ve reached today’s conversation limit. Come back tomorrow.",
  "error.cap.costMonthly": "You’ve reached this month’s practice limit. It resets at the start of next month.",
  "error.ai.unavailable": "Feedback is temporarily unavailable. You can continue, or come back to this step later.",
  "error.pronunciation.unclear": "I couldn’t analyse the audio clearly. Try again in a quieter place, or continue with text practice.",
  "error.mic.denied": "Pronunciation is unavailable in this browser. You can continue with writing practice.",
  "error.network.generic": "Something went wrong. Please try again.",
} as const;

export type Messages = typeof messages;
export type MessageKey = keyof Messages;
