export const admin = {
  // Page header
  heading: "Admin",
  subheading: "Operations dashboard",
  refreshedAt: "Refreshed",

  // Pending-deletions alert banner
  alert: {
    pendingDeletions:
      "{count, plural, one{# data deletion request awaiting processing} other{# data deletion requests awaiting processing}}",
    gdprNote:
      "GDPR Article 12(3) requires completion within 30 days of requested_at. Follow docs/runbooks/data-deletion.md.",
  },

  // Top stat cards
  stat: {
    totalUsers: "Total users",
    newUsersThisWeek: "+{count, number} this week",
    lessonsStarted: "Lessons started",
    lessonsStartedThisWeek: "{count, number} this week",
    lessonsCompleted: "Lessons completed",
    completionRate: "{pct, number}% completion rate",
    totalAiCost: "Total AI cost",
    allTime: "all time",
  },

  // Section card titles / subtitles
  section: {
    dailyActiveUsers: "Daily active users",
    last14Days: "Last 14 days",
    weeklyActiveUsers: "Weekly active users",
    last8Weeks: "Last 8 weeks",
    signupToFirstLesson: "Signup to first lesson",
    retention: "Retention",
    cefrBands: "CEFR band distribution",
    vocabCardStates: "Vocab card states",
    conversationSessions: "Conversation sessions",
    pronunciationScores: "Pronunciation scores",
    pronunciationScoresSubtitle:
      "{count, number} assessments — averages (0–100)",
    stepAttemptQuality: "Step attempt quality",
    stepAttemptQualitySubtitle:
      "First-attempt pass rate and repair loop effectiveness across all learners",
    skillMasteryDistribution: "Skill mastery — status distribution",
    skillMasteryDistributionSubtitle:
      "{records, number} records across {learners, number} learners",
    chunkSrsHealth: "Chunk SRS health",
    chunkSrsHealthSubtitle: "Spaced-repetition cards across all learners",
    hardestSkills: "Hardest skills (bottom 10 by avg mastery)",
    hardestSkillsSubtitle:
      "Skills where learners struggle most — ranked by average mastery score ascending",
    scenarioEngagement: "Scenario engagement",
    scenarioEngagementSubtitle:
      "Which scenarios learners are practising, completions, and average mastery",
    conversationCostAnalytics: "Conversation cost analytics",
    conversationCostAnalyticsSubtitle:
      "Real cost breakdown for the audio conversation feature — TTS, STT, and grading. Audio turns use actual token counts from OpenAI; realtime sessions are estimates at session-start.",
    conversationTopSpenders: "Conversation — top spenders (all time)",
    usersNearCap: "Users near monthly cost cap",
    usersNearCapSubtitle: "Cap: £{cap}/month. Showing users at ≥30%.",
    apiUsage: "API usage & costs",
    apiUsageSubtitle:
      "All-time, broken down by provider and operation. Input/output units are tokens (Anthropic/OpenAI) or audio seconds (Azure).",
    gradingLatency: "AI grading latency",
    pronunciationLatency: "Pronunciation assessment latency",
    capHits: "Usage cap hits",
    capHitsSubtitle: "Last 14 days — days where learners hit daily/weekly caps",
    costPerLearner: "Cost per learner",
    costPerLearnerSubtitle: "Top 10 by all-time AI spend",
    organisations: "Organisations",
    cohortReport: "Cohort report",
    referralCodes: "Referral codes",
    utmSources: "UTM acquisition sources",
    consentRates: "Consent rates",
    dataDeletionRequests: "Data deletion requests",
  },

  // Funnel / retention labels
  funnel: {
    signedUp: "Signed up",
    startedLesson: "Started a lesson",
    day1Return: "Day 1 return",
    day7Return: "Day 7 return",
  },

  // Conversation stat cards
  conv: {
    totalSessions: "Total sessions",
    completed: "Completed",
    completionRate: "Completion rate",
  },

  // Conversation cost breakdown labels
  convCost: {
    allTimeCost: "All-time conv. cost",
    thisMonth: "This month",
    avgCostPerSession: "Avg cost / session",
    avgTurnsPerSession: "Avg turns / session",
    audioTurns: "Audio turns (TTS + STT)",
    realtimeSessions: "Realtime sessions (WebRTC)",
    conversationGrading: "Conversation grading",
  },

  // Pronunciation score card labels
  pron: {
    accuracy: "Accuracy",
    fluency: "Fluency",
    completeness: "Completeness",
    prosody: "Prosody",
  },

  // Repair / retry stat card labels
  repair: {
    stepAttempts: "Step attempts",
    allTime: "all time",
    retryRate: "Retry rate",
    retriedSub: "{count, number} retried",
    firstAttemptPass: "1st-attempt pass",
    firstAttemptSub: "correct on first try",
    retryPassRate: "Retry pass rate",
    retryPassSub: "correct after retry",
  },

  // Chunk SRS stat card labels
  chunk: {
    totalCards: "Total chunk cards",
    dueForReview: "Due for review now",
    learnersWithDue: "Learners with due cards",
  },

  // Table column headers
  table: {
    // Cohort table
    cohort: "Cohort",
    status: "Status",
    enrolled: "Enrolled",
    activated: "Activated",
    activation: "Activation",
    day1: "Day 1",
    day7: "Day 7",
    writing: "Writing",
    speaking: "Speaking",
    avgCost: "Avg cost",

    // Usage table
    service: "Service",
    operation: "Operation",
    calls: "Calls",
    inputUnits: "Input units",
    outputUnits: "Output units",
    costGbp: "Cost (GBP)",
    p50ms: "p50 ms",
    p95ms: "p95 ms",

    // Cap hits
    day: "Day",
    events: "Events",
    usersAffected: "Users affected",

    // Latency
    // (Day, Calls, p50 ms, p95 ms reused above)

    // Cost per learner
    learner: "Learner",
    totalCostGbp: "Total cost (GBP)",

    // Organisations
    organisation: "Organisation",
    type: "Type",
    members: "Members",

    // Referral codes
    code: "Code",
    campaign: "Campaign",
    maxRedemptions: "Max redemptions",
    expires: "Expires",

    // Hardest skills
    skill: "Skill",
    learners: "Learners",
    avgMastery: "Avg mastery",
    avgErrorRate: "Avg error rate",

    // Scenario engagement
    scenario: "Scenario",
    completions: "Completions",

    // Consent rates
    consentType: "Type",
    granted: "Granted",
    total: "Total",
    rate: "Rate",

    // Conversation top spenders
    convCostGbp: "Conv. cost (GBP)",
    audioTurns: "Audio turns",
    gradingCalls: "Grading calls",

    // Cap proximity
    monthSpendGbp: "Month spend (GBP)",
    pctOfCap: "% of cap",
    capBar: "Cap bar",

    // DAU / WAU
    date: "Date",
    weekStarting: "Week starting",
    activeUsers: "Active users",

    // Conversation cost breakdown
    component: "Component",
    model: "Model",
    pctOfConvTotal: "% of conv. total",
  },

  // Empty-state strings
  empty: {
    noCohorts: "No cohorts yet.",
    noApiUsage: "No API usage recorded yet.",
    noCapHits: "No cap hit events in the last 14 days.",
    noLearnerCost: "No learner cost data yet.",
    noOrgs: "No organisations yet.",
    noReferralCodes: "No referral codes yet.",
    noSkillMastery:
      "No skill mastery data yet — complete some lessons to see this.",
    noScenarioEngagement: "No scenario engagement yet.",
    noConvUsage: "No conversation usage recorded yet.",
    noUsageEvents: "No usage events yet.",
    noConsent: "No consent records yet.",
    noDeletionRequests: "No deletion requests on record.",
    noUtm: "No UTM attribution data yet.",
    noLatencyData: "No {label} data in the last 14 days.",
    noDistributionData: "No {label} data yet.",
    noUsersNearCap:
      "No users above 30% of their monthly cap (£{cap}/month).",
  },

  // Unit label strings embedded in usage table cells
  units: {
    inputTokens: "input tokens",
    outputTokens: "output tokens",
    audioSec: "audio sec",
  },
} as const;
