export type CEFRBand = "Intro" | "A1 Review" | "A2 Consolidation" | "B1 Bridge";
export type CoursePhase = "phase_1" | "phase_2";
export type ReviewBand = "acquisition" | "consolidation" | "maintenance";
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
  | "reflection";
export type PassageType = "email" | "chat" | "dialogue" | "sign" | "article" | "social_post" | "menu";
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
}

export interface GrammarPattern {
  id: string;
  pattern: string;
  explanation: string;
  prerequisiteIds: string[];
}

export interface Exercise {
  id: string;
  lessonId: string;
  stepType: LessonStepType;
  interactionMode?: "read_write" | "listen_type" | "speak_response";
  prompt: string;
  expectedOutputs: string[];
  allowedVariants: string[];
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
  passageType?: PassageType;
  passageText?: string;
  passageMeta?: Record<string, string>;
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
  unitIntro?: LessonIntro;
  targetSkills: string[];
  prerequisiteTags: string[];
  published: boolean;
  chapterLabel: string;
  itemIds: string[];
  grammarPatternIds: string[];
  exerciseIds: string[];
  stretchPreview: boolean;
}

export interface LessonSession {
  id: string;
  userId: string;
  lessonId: string;
  currentStepIndex: number;
  state: SessionState;
  completedStepIds: string[];
  retryCounts: Record<string, number>;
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
}
