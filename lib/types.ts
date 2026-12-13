export type CEFRBand = "Intro" | "A1 Review" | "A2 Consolidation" | "B1 Bridge";
export type CoursePhase = "phase_1" | "phase_2";
export type ReviewBand = "acquisition" | "consolidation" | "maintenance";
export type FSRSGrade = 1 | 2 | 3 | 4;
export type LessonStepType =
  | "retrieval"
  | "input"
  | "comprehension_task"
  | "noticing"
  | "focus_on_form"
  | "controlled_practice"
  | "production"
  | "feedback"
  | "transfer"
  | "reflection"
  | "conversation"
  | "instruct";

// Ordered list of canonical lesson steps. "instruct" is optional and always
// comes first when present. "conversation" is optional and always placed before
// "reflection". Both are excluded from the strict ordering check but must not
// appear out of position relative to other steps.
export const CANONICAL_LESSON_STEP_ORDER: LessonStepType[] = [
  "instruct", "retrieval", "input", "comprehension_task", "noticing",
  "focus_on_form", "controlled_practice", "production",
  "feedback", "transfer", "reflection",
];

// Suggested step order for classroom_language genre lessons.
// The validator does not enforce strict ordering here — only that at least one
// "instruct" step is present. Other steps are optional and can vary by lesson.
export const CLASSROOM_LANGUAGE_STEP_ORDER: LessonStepType[] = [
  "instruct", "noticing", "controlled_practice", "feedback", "reflection",
];

/**
 * Supported learner languages.
 *
 * This is the single switch that gates multi-language support. To add a
 * second language: widen this union (e.g. `"nl" | "de"`), then add the
 * corresponding rows to the `languages`/`language_locales` tables and ship
 * matching prompt files in `prompts/`. Every fallback in the codebase
 * routes through `DEFAULT_LANGUAGE_ID` so flipping the default is one edit.
 */
export type LanguageId = "nl";

/**
 * The product default learner language. Both client and server code must
 * import this rather than writing a literal "nl"; this file is client-safe
 * (no Supabase imports) so it can be referenced from React components too.
 */
export const DEFAULT_LANGUAGE_ID: LanguageId = "nl";

// Target ID format: <languageId>-<band>-<topic>-<slug>-<nnn>
// e.g. nl-intro-greetings-lesson-001
// Existing IDs that predate this format are tracked in docs/content-id-migration.md.
export const CONTENT_ID_REGEX = /^[a-z]{2}-[a-z0-9]+-[a-z0-9]+-[a-z0-9]+-\d{3}$/;

export type LessonGenre = "standard" | "classroom_language" | "scenario_attempt";

export type SkillCategory = "grammar" | "lexis" | "pronunciation" | "function" | "register" | "discourse";

export interface Skill {
  id: string;               // e.g. "nl.grammar.perfect.auxiliary_zijn"
  languageId: LanguageId;
  label: string;
  category: SkillCategory;
  cefrBand: CEFRBand | "Intro";
  description: string;
  examples: string[];
  prerequisites: string[];  // skill IDs
  version: number;
}

export type ScenarioChunkType = "phrase_chunk" | "domain_vocab" | "communicative_frame";

export interface ScenarioChunk {
  id: string;               // e.g. "nl.scenario.huisarts.chunk.afspraak_maken"
  scenarioId: string;
  type: ScenarioChunkType;
  text: string;
  englishGloss: string;
  acceptedTranslations?: string[];
  vocabTier: 0 | 1 | 2 | 3; // 0=function words, 1=core, 2=scenario-functional, 3=specialised
  targetModes: { recognition: string; production: string };
  dependsOn: string[];      // skill IDs and other chunk IDs
  languageId: LanguageId;
  introducedInVariant?: number; // which scenario variant first introduces this chunk; absent = variant 1
}

export interface Scenario {
  id: string;               // e.g. "nl.scenario.huisarts"
  languageId: LanguageId;
  label: string;
  description: string;
  cefrTarget: string;       // entry-level expectation
  communicativeFunctions: string[];
  requiredSkills: string[]; // skill IDs
  version: number;
}

// Step order for scenario_attempt genre lessons.
// instruct (situation) → production (first attempt) → feedback → focus_on_form
// → controlled_practice → transfer (free production) → production (speaking)
// → conversation (follow-up) → reflection (save + schedule chunks)
export const SCENARIO_ATTEMPT_STEP_ORDER: LessonStepType[] = [
  "instruct", "production", "feedback", "focus_on_form",
  "controlled_practice", "transfer", "production", "conversation", "reflection",
];
export type PassageType = "email" | "chat" | "dialogue" | "sign" | "article" | "social_post" | "menu";

// ---------------------------------------------------------------------------
// Step rating config — shared between lib/logic.ts (grade routing) and
// components (UI rendering). Lives here per architecture rule 4.
// ---------------------------------------------------------------------------

export type StepRatingMode = "reading" | "recall" | "freeProduction" | "general";

export interface RatingButton {
  grade: FSRSGrade;
  label: string;
  tip: string;
}

export interface StepRatingConfig {
  mode: StepRatingMode;
  /** Use "{target}" as placeholder for item name in recall mode. */
  questionTemplate: string;
  buttons: readonly RatingButton[];
}

/** Step types where the user's self-rating reflects memory retrieval effort
 *  and should override autoGrade for SRS scheduling. */
export const SELF_RATING_STEP_TYPES = new Set<LessonStepType>([
  "retrieval", "controlled_practice", "production", "transfer",
]);

export const STEP_RATING_CONFIGS: Record<StepRatingMode, StepRatingConfig> = {
  freeProduction: {
    mode: "freeProduction",
    questionTemplate: "How freely did you express yourself?",
    buttons: [
      { grade: 1, label: "Barely managed",   tip: "I couldn't express this or needed to look things up" },
      { grade: 2, label: "With effort",      tip: "I got the meaning across but it felt forced or unnatural" },
      { grade: 3, label: "Fairly fluently",  tip: "I expressed myself clearly with only minor hesitation" },
      { grade: 4, label: "Very fluently",    tip: "I expressed myself naturally and confidently" },
    ],
  },
  reading: {
    mode: "reading",
    questionTemplate: "How easily did you read and understand the passage?",
    buttons: [
      { grade: 1, label: "Very difficult",     tip: "I had to work hard to follow the text" },
      { grade: 2, label: "Somewhat difficult", tip: "Got the gist but missed some details" },
      { grade: 3, label: "Fairly easily",      tip: "Understood it well with minor effort" },
      { grade: 4, label: "Very easily",        tip: "Read and understood without difficulty" },
    ],
  },
  recall: {
    mode: "recall",
    questionTemplate: "How well did you recall {target}?",
    buttons: [
      { grade: 1, label: "Had to check",         tip: "I blanked, peeked at the hint, or needed help" },
      { grade: 2, label: "Recalled with effort", tip: "I got it but had to work hard or made a slip" },
      { grade: 3, label: "Recalled correctly",   tip: "I recalled it correctly with normal effort" },
      { grade: 4, label: "Recalled instantly",   tip: "I knew this immediately — barely any effort" },
    ],
  },
  general: {
    mode: "general",
    questionTemplate: "How well did you handle this?",
    buttons: [
      { grade: 1, label: "Had to check", tip: "I needed to look it up or get help" },
      { grade: 2, label: "With effort",  tip: "I got there but it took work" },
      { grade: 3, label: "Got it",       tip: "I handled it correctly" },
      { grade: 4, label: "Very easily",  tip: "No difficulty at all" },
    ],
  },
};

export function getStepRatingConfig(stepType: string): StepRatingConfig {
  if (stepType === "input" || stepType === "comprehension_task") return STEP_RATING_CONFIGS.reading;
  if (stepType === "transfer" || stepType === "production") return STEP_RATING_CONFIGS.freeProduction;
  if (SELF_RATING_STEP_TYPES.has(stepType as LessonStepType)) return STEP_RATING_CONFIGS.recall;
  return STEP_RATING_CONFIGS.general;
}
export type ErrorType =
  | "verb_form"
  | "word_order"
  | "article"
  | "spelling"
  | "register"
  | "vocabulary"
  | "meaning"
  | "none";
export type NextAction = "retry" | "advance" | "compare_model" | "mini_lesson";
export type ReviewStatus = "unseen" | "exposed" | "recalled_once" | "stable" | "overdue" | "failed";
export type SessionState = "active" | "completed";

// Supabase-backed profile row (Phase A). Replaces UserProfile as source of
// truth once the Supabase store path is active (A6).
export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  timezone: string;
  ui_locale: string;
  native_language_code: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  currentBand: CEFRBand;
  goal: string;
  selfRatedCefr: string;
  duolingoStatus: string;
  lessonLength: string;
  skillFocus: string[];
  overrideB1: boolean;
}

export interface CourseSection {
  id: string;
  phase: CoursePhase;
  label: string;
  cefrBand: CEFRBand;
  ordering: number;
  prerequisiteBand?: CEFRBand;
  contentVersion?: number;
  languageId?: LanguageId;
}

export interface LanguageItem {
  id: string;
  text: string;
  translation: string;
  lemma: string;
  pos: string;
  cefr: string;
  source: "duolingo" | "contact_b1" | "custom";
  tags: string[];
  introducedAt: string;
  audioUrl?: string;
  notes: string;
  pronunciationTags?: string[];
  contentVersion?: number;
  languageId?: LanguageId;
}

export interface GrammarPattern {
  id: string;
  pattern: string;
  explanation: string;
  prerequisiteIds: string[];
  /** Skill ids (content/nl/skills.ts) this grammar practises, for ranking mistakes. */
  skillIds?: string[];
  contentVersion?: number;
  languageId?: LanguageId;
}

export interface Exercise {
  id: string;
  lessonId: string;
  contentVersion?: number;
  languageId?: LanguageId;
  stepType: LessonStepType;
  interactionMode?: "read_write" | "listen_type" | "speak_response" | "tap_sound_match" | "matching";
  prompt: string;
  expectedOutputs: string[];
  allowedVariants: string[];
  /** Fill-ins with several blanks: accepted answers for each blank, in order. */
  gapAnswers?: string[][];
  scoringMode: "exact" | "variant" | "rubric";
  targetItemIds: string[];
  audioUrl?: string;
  transcript?: string;
  ttsText?: string;
  dialogueLines?: {
    speaker: string;
    text: string;
    voice?: "female" | "male" | "child" | "neutral";
  }[];
  hint?: string;
  explanation?: string;
  tutorNote?: string;
  /** Illustrative answer for display only. Excluded from grading targets. */
  exampleAnswer?: string;
  promptParts?: { label: string; placeholder?: string }[];
  passageType?: PassageType;
  passageText?: string;
  passageMeta?: Record<string, string>;
  pronunciationRef?: string;
  conversationConfig?: ConversationConfig;
  soundCueWord?: string;
  soundCuePhonemeIpa?: string;
  soundCueLabel?: string;
  displayTokens?: string[];
  correctTokens?: string[];
  matchingSubtype?: "written_to_audio" | "written_to_written";
  matchingPairs?: Array<{
    leftText: string;
    leftPhonemeIpa?: string;
    rightText: string;
  }>;
  requiredTerms?: string[];
  // instruct step type only — array of mini-cards the learner advances through
  instructCards?: InstructCard[];
  // Skill graph linkage (B3). skillId is the primary skill being practiced.
  // secondarySkillIds are co-practiced or prerequisite skills also activated.
  skillId?: string;
  secondarySkillIds?: string[];
}

export interface ConversationConfig {
  turns: number;
  scenario: string;
  suggestedResponses?: string[];
  targetGrammarNote?: string;
  /** How the tutor should open the conversation. Include 1–2 example phrases. */
  openingInstruction?: string;
}

// One card in an instruct step. The learner advances through cards with "Next".
// All fields except body are optional — a card can be as simple as a term + gloss,
// or as rich as audio + dialogue + pronunciation note.
export interface InstructCard {
  title?: string;           // short label shown as a heading, e.g. "schrijven"
  body: string;             // main text: gloss, explanation, or usage note (required)
  exampleText?: string;     // example sentence or usage in context
  // Audio: TTS text for male/female voice playback. audioUrl* for pre-recorded files.
  // Actual TTS generation is a future concern; fields are present for content authoring.
  ttsTextMale?: string;
  ttsTextFemale?: string;
  audioUrlMale?: string;
  audioUrlFemale?: string;
  // Structured dialogue audio (same shape as Exercise.dialogueLines)
  dialogueLines?: { speaker: string; text: string; voice?: "female" | "male" | "child" | "neutral" }[];
  pronunciationNote?: string; // IPA or plain-English pronunciation tip
  // Future: imageUrl?: string; videoUrl?: string;
}

export const GRADE_COLORS: Record<FSRSGrade, string> = { 1: "#FC8181", 2: "#ED8936", 3: "#68D391", 4: "#48BB78" };

// A lemma target accepts its inflections. Keep explicitly requested forms
// (e.g. "bevalt") specific, and avoid substring hits like "verwennen".
const lemmaPatterns = new Map([
  ["wennen", /(?<![\p{L}\p{M}])(?:wen|went|wennen|wende|wenden|gewend)(?![\p{L}\p{M}])/iu],
]);

const SUBJECT_PRONOUNS = new Set(["ik", "je", "jij", "hij", "zij", "ze", "we", "wij", "u", "jullie", "het"]);

export function termToRegex(term: string): RegExp {
  const lemma = lemmaPatterns.get(term.toLowerCase());
  if (lemma) return lemma;
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = term.split("...").map((p) => escape(p.trim()));
  let body = parts.join(".+");
  if (parts.length === 1) {
    const words = term.trim().split(/\s+/).map(escape);
    if (words.length >= 2) {
      const [first, second, ...rest] = words;
      const tail = rest.length ? ` ${rest.join(" ")}` : "";
      body = SUBJECT_PRONOUNS.has(first.toLowerCase())
        // Inversion: "ik woon" also as "woon ik" (In Utrecht woon ik).
        ? `(?:${first} ${second}|${second} ${first})${tail}`
        // The subject can sit between a verb-first pair: "voelt ze zich".
        : `${first}(?: (?:${[...SUBJECT_PRONOUNS].join("|")}))? ${[second, ...rest].join(" ")}`;
    }
  }
  // Whole words only: "is" must not match inside "gisteren".
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "iu");
}

export function matchesTerm(term: string, input: string): boolean {
  return termToRegex(term).test(input) || separableVerbForms(term).some((re) => re.test(input));
}

const SEPARABLE_PARTICLES = ["terug", "samen", "door", "mee", "uit", "aan", "op", "af", "in", "na", "om", "toe", "weg", "bij", "over"];
// A particle followed by one of these is a preposition ("in de trein"), not the verb's particle.
const NOT_A_PARTICLE_AFTER = "de|het|een|mijn|je|jouw|zijn|haar|ons|onze|jullie|hun|uw|dit|dat|deze|die";

/**
 * A separable verb ("inchecken") also counts in its split forms: "in te
 * checken", "ingecheckt", "ik check … in". Empty for any other term.
 */
function separableVerbForms(term: string): RegExp[] {
  const word = term.trim().toLowerCase();
  if (/\s/.test(word) || !word.endsWith("en")) return [];
  const particle = SEPARABLE_PARTICLES.find((p) => word.startsWith(p) && word.length >= p.length + 5);
  if (!particle) return [];
  const infinitive = word.slice(particle.length);
  let stem = infinitive.slice(0, -2);
  if (/([bcdfgklmnprst])\1$/.test(stem)) stem = stem.slice(0, -1); // stappen → stap
  const forms = `${stem}(?:t|en|te|ten|de|den)?`;
  const b = "(?<![\\p{L}])", e = "(?![\\p{L}])";
  return [
    new RegExp(`${b}${particle} te ${infinitive}${e}`, "iu"),
    new RegExp(`${b}${particle}ge${stem}[td]?${e}`, "iu"),
    new RegExp(`${b}${forms}(?: [\\p{L}'-]+){0,5}? ${particle}${e}(?! (?:${NOT_A_PARTICLE_AFTER})${e})`, "iu"),
  ];
}

/**
 * Pick which of a lesson's items an exercise actually exercises, by matching each
 * item's taught surface form (`text`) against the exercise's prompt and expected
 * outputs (whole-word, diacritic-preserving). Used to set Exercise.targetItemIds
 * per step instead of letting every step inherit the whole lesson's item list.
 *
 * Why it matters: targetItemIds drives BOTH the recall self-rating label ("How well
 * did you recall X?") AND the SRS update (every targeted item's schedule is graded
 * with the attempt). If a single-item retrieval inherits all lesson items, the label
 * reads "X and Y" and Y's schedule gets graded on a recall of X — neither is correct.
 *
 * Conservative by design: it only narrows when at least one item's form is positively
 * found in the exercise. If none match (e.g. free-production/reflection steps that name
 * no specific taught form), it returns the full lesson list unchanged, so no item loses
 * review coverage it should have. Whole-word matching (not substring) so e.g. the lemma
 * fragment "zien" does not spuriously match inside "gezien".
 */
export function deriveTargetItemIds(
  lessonItemIds: string[],
  items: Pick<LanguageItem, "id" | "text">[],
  references: string[],
): string[] {
  const haystack = references.filter((r) => Boolean(r && r.trim()));
  if (haystack.length === 0) return [...lessonItemIds];
  const wordMatch = (form: string, text: string): boolean => {
    const escaped = form.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!escaped) return false;
    return new RegExp(`(^|[^\\p{L}])${escaped}([^\\p{L}]|$)`, "iu").test(text);
  };
  const referenced = lessonItemIds.filter((id) => {
    const item = items.find((it) => it.id === id);
    if (!item) return false;
    return haystack.some((ref) => wordMatch(item.text, ref));
  });
  return referenced.length > 0 ? referenced : [...lessonItemIds];
}

export type PronunciationErrorType = "None" | "Omission" | "Insertion" | "Mispronunciation";

export interface PronunciationPhoneme {
  phoneme: string;
  accuracy: number;
}

export interface PronunciationSyllable {
  text: string;
  accuracy: number;
}

export interface PronunciationWord {
  word: string;
  accuracy: number;
  errorType?: PronunciationErrorType;
  offset?: number;    // seconds from start of recording
  duration?: number;  // seconds
  syllables?: PronunciationSyllable[];
  phonemes?: PronunciationPhoneme[];
}

export interface PronunciationResult {
  transcript: string;
  scores: {
    accuracy: number;
    fluency?: number;
    completeness?: number;
    pronunciation?: number;
    prosody?: number;
  };
  words: PronunciationWord[];
}

export interface LessonIntro {
  overview: string;
  revises: string[];
  practices: string[];
  introduces: string[];
  connection: string;
  preparesFor: string;
  languageNote?: string;
  supportTerms?: {
    term: string;
    meaning: string;
  }[];
}

export interface Lesson {
  id: string;
  sectionId: string;
  title: string;
  cefrBand: CEFRBand;
  lessonGenre?: LessonGenre; // defaults to "standard" when absent
  scenarioId?: string;       // links scenario_attempt lessons to their Scenario definition
  scenarioVariantOrder?: number; // 1..N within a scenario family; absent = legacy single-variant
  unitIntro?: LessonIntro;
  targetSkills: string[];
  prerequisiteTags: string[];
  published: boolean;
  chapterLabel: string;
  itemIds: string[];
  grammarPatternIds: string[];
  exerciseIds: string[];
  stretchPreview: boolean;
  contentVersion?: number;
  languageId?: LanguageId;
}

export interface LessonSession {
  id: string;
  userId: string;
  lessonId: string;
  currentStepIndex: number;
  state: SessionState;
  completedStepIds: string[];
  retryCounts: Record<string, number>;
  isReview?: boolean;
  // Item-centric review composition (ADR-015): ordered exercise ids assembled
  // at start for a review session, drawn across lessons rather than replaying
  // one lesson verbatim. Absent for normal lessons; when present, getSessionView
  // builds the step list from these instead of lesson.exerciseIds.
  reviewExerciseIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Attempt {
  id: string;
  sessionId?: string;
  exerciseId: string;
  itemId?: string;
  userId: string;
  inputText: string;
  inputAudioUrl?: string | null;
  correctnessScore: number;
  communicativeSuccess: boolean;
  targetError: ErrorType;
  retryCount: number;
  latencyMs: number;
  createdAt: string;
  /** Mistake-library ids detected in this answer (misconception engine). */
  errorTags?: string[];
}

export interface ConversationFix {
  /** The learner's words, quoted from the transcript. */
  said: string;
  /** The corrected, natural version. */
  better: string;
  /** A few words naming the rule. */
  rule: string;
  /** The learner copied this from the tutor, whose phrasing was also wrong. */
  fromTutor?: boolean;
}

export interface ConversationFeedbackDetail {
  strength?: { quote: string; why: string };
  fixes: ConversationFix[];
  /** Optional nudge to say more (not an error). */
  stretch?: string;
  /** Required words the learner never used, called out explicitly. */
  missingRequired?: string[];
}

export interface FeedbackEvent {
  id: string;
  attemptId: string;
  gradingSource?: "anthropic" | "deterministic";
  hint: string;
  retryRequested: boolean;
  modelAnswer: string;
  explanation: string;
  correctionNote?: string;
  annotatedAnswer?: {
    original: string;
    spans: {
      text: string;
      status: "ok" | "issue";
      message?: string;
      suggestion?: string;
    }[];
  };
  nextAction: NextAction;
  confirmedTerms?: string[];
  /** Structured conversation feedback (conversation steps only). */
  conversationFeedback?: ConversationFeedbackDetail;
}

export interface ReviewSchedule {
  id: string;
  itemId: string;
  userId: string;
  status: ReviewStatus;
  intervalDays: number;
  dueAt: string;
  lastResult: "success" | "failure" | "new";
  timesSeen: number;
  consecutiveSuccesses: number;
  lapsesCount: number;
  stability?: number;
  difficulty?: number;
}

export interface ErrorProfile {
  id: string;
  userId: string;
  errorType: ErrorType;
  frequency: number;
  recentExamples: string[];
}

export interface CanDoStatement {
  id: string;
  statement: string;
  cefr: string;
  linkedSectionIds: string[];
  masteryState: "not_started" | "in_progress" | "secure";
  mode?: "reception" | "production" | "interaction" | "mediation";
  evidenceCriteria?: string;
}

export interface PlacementTask {
  id: string;
  type: "vocab" | "grammar" | "listening" | "writing";
  prompt: string;
  expectedKeywords: string[];
}

export type MisconceptionSeverity = "high" | "medium" | "low";

export interface Misconception {
  id: string;               // e.g. "nl.transfer.en.have_gone_heb_gegaan"
  languageId: LanguageId;
  pattern: string;          // regex string (case-insensitive) to match against learner text
  targetSkillId: string;    // must reference a real skill ID
  likelyCause: string;      // e.g. "English transfer: 'have gone'"
  repairPrompt: string;     // learner-facing one-liner shown as feedback
  /** Learner-facing name of the rule, shown on the feedback card. */
  rule?: string;
  examples: string[];       // ["ik heb gegaan", "hij heeft gefietst naar school"]
  severity: MisconceptionSeverity;
  cefrBand: CEFRBand | "Intro";
  version: number;
  /** Only a mistake in this setting: "formal" entries apply where the lesson asks for u. */
  context?: "formal";
}

// ---------------------------------------------------------------------------
// B7 — Learner mastery overlay
// ---------------------------------------------------------------------------

export type MasteryStatus = "unseen" | "unstable" | "developing" | "stable" | "mastered";

export interface LearnerSkillProgress {
  id: string;               // e.g. "lsp-{userId}-{skillId}"
  userId: string;
  languageId: LanguageId;
  skillId: string;          // references Skill.id
  mastery: number;          // 0..1
  evidenceCount: number;
  errorCount: number;
  lastEvidenceAt: string | null;  // ISO date string
  status: MasteryStatus;
  updatedAt: string;
}

export interface LearnerScenarioProgress {
  id: string;
  userId: string;
  languageId: LanguageId;
  scenarioId: string;       // references Scenario.id
  attempts: number;
  completions: number;
  mastery: number;          // 0..1
  lastPractisedAt: string | null;
  updatedAt: string;
}

export interface LearnerChunkProgress {
  id: string;
  userId: string;
  scenarioChunkId: string;  // references ScenarioChunk.id
  /** 0..1 — how well learner recognises this chunk */
  recognition: number;
  /** 0..1 — how well learner can produce this chunk */
  production: number;
  lastReviewedAt: string | null;
  dueAt: string | null;     // ISO date string — when next SRS review is due
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// B8 — Adaptive next-best exercise
// ---------------------------------------------------------------------------

export type NextExerciseKind =
  | "scenario_continue"
  | "repair_drill"
  | "srs_review"
  | "transfer_task"
  | "free_production";

export interface NextExercise {
  kind: NextExerciseKind;
  scenarioId?: string;
  stepId?: string;          // for scenario_continue
  skillId?: string;         // for repair_drill, transfer_task
  cardIds?: string[];       // for srs_review (scenarioChunkId or vocab item IDs)
  frame?: string;           // for free_production — a sentence starter or context
  lessonId?: string;        // for scenario_continue/transfer_task — concrete lesson to start
  variantOrder?: number;    // for scenario_continue/transfer_task — which variant in the family
  rationale: string;        // plain-English explanation of why this was chosen (for debugging/logging)
}

export interface AppState {
  users: UserProfile[];
  courseSections: CourseSection[];
  lessons: Lesson[];
  languageItems: LanguageItem[];
  grammarPatterns: GrammarPattern[];
  exercises: Exercise[];
  lessonSessions: LessonSession[];
  attempts: Attempt[];
  feedbackEvents: FeedbackEvent[];
  reviewSchedules: ReviewSchedule[];
  errorProfiles: ErrorProfile[];
  canDoStatements: CanDoStatement[];
  placementTasks: PlacementTask[];
  skills: Skill[];
  scenarios: Scenario[];
  scenarioChunks: ScenarioChunk[];
  misconceptions: Misconception[];
  learnerSkillProgress: LearnerSkillProgress[];
  learnerScenarioProgress: LearnerScenarioProgress[];
  learnerChunkProgress: LearnerChunkProgress[];
}
