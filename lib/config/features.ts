// Feature flag type and environment defaults. Safe to import in client components.
// Server-side resolution (org/cohort overrides) lives in lib/config/features.server.ts.

export type Features = {
  pronunciation: boolean;
  conversation: boolean;
  payments: boolean;
  partnerBranding: boolean;
  teacherDashboard: boolean;
  scenarioMode: boolean;       // Phase B kill-switch
  misconceptionEngine: boolean;
};

export const DEFAULT_FEATURES: Features = {
  pronunciation: process.env.FEATURE_PRONUNCIATION !== "false",
  conversation: process.env.FEATURE_CONVERSATION !== "false",
  payments: process.env.FEATURE_PAYMENTS === "true",
  partnerBranding: process.env.FEATURE_PARTNER_BRANDING === "true",
  teacherDashboard: process.env.FEATURE_TEACHER_DASHBOARD === "true",
  scenarioMode: process.env.FEATURE_SCENARIO_MODE === "true",
  misconceptionEngine: process.env.FEATURE_MISCONCEPTION_ENGINE === "true",
};
