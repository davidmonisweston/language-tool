export const settings = {
  heading: "Settings",
  saveIdle: "Save changes",
  savePending: "Saving…",
  deleteIdle: "Delete my data",
  deletePending: "Submitting…",

  // Section headings
  profile: "Profile",
  dataPrivacy: "Data & privacy",

  // Profile fields
  displayNameLabel: "Display name",
  displayNamePlaceholder: "Your name",
  timezoneLabel: "Timezone",
  interfaceLanguageLabel: "Interface language",

  // Locale option labels (values stay as BCP-47 tags). Only locales in
  // SUPPORTED_LOCALES are offered; add a label here when a locale ships.
  localeEnGb: "English (UK)",

  // Speech-processing consent (optional, revocable; gates every speaking exercise)
  speechConsentHeading: "Speaking practice",
  speechConsentHelp:
    "Speaking exercises and conversations send your recorded audio to OpenAI (transcription and conversation practice) and Microsoft Azure (pronunciation scoring). Recordings are kept for up to 30 days, then deleted. You can change this at any time.",
  speechConsentLabel: "I consent to my voice recordings being processed for speaking practice.",
  speechConsentStatusOn: "Speaking practice is on.",
  speechConsentStatusOff: "Speaking practice is off. Speaking exercises and conversations will be skipped.",
  speechConsentSave: "Save choice",

  // Deletion section
  deletionSuccess: "Your deletion request has been received. We will process it within 30 days.",
  deletionWarning:
    "Requesting deletion will permanently remove your account and all practice data. This cannot be undone.",

  // Admin-only tools (rendered only for platform admins)
  adminTools: "Admin tools",
  adminNextLessonHelp:
    "Jump straight into any lesson at any step, bypassing the normal sequence and gating. This replaces your current in-progress session.",
  adminLessonLabel: "Lesson",
  adminStepLabel: "Start at step",
  adminStartButton: "Start lesson",
  adminStartPending: "Starting…",
  adminNoLessons: "No lessons are available to start.",
} as const;
