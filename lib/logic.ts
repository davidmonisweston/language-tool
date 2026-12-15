import { gradeWithRubric as evaluateRubricWithAnthropic, respondToReflection, RubricEvaluation } from "@/lib/providers/grading";
import { initialState } from "@/lib/data";
import { DEFAULT_FEATURES } from "@/lib/config/features";
import { diagnoseAttempt, lessonSkillIds } from "@/lib/diagnostics/attempt-diagnosis";
import type { DetectedIssue } from "@/lib/diagnostics/types";
import { getAppStateForUser, saveLessonSession, recordStepAttempt, upsertUserPreferences } from "@/lib/store";
import { assessPronunciation, PronunciationOutcome } from "@/lib/providers/pronunciation";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { displayTerm } from "@/lib/display";
import { extractClozeTemplate } from "@/lib/markdown";
import { AppState, Attempt, CanDoStatement, CANONICAL_LESSON_STEP_ORDER, CEFRBand, ErrorType, Exercise, FeedbackEvent, FSRSGrade, GrammarPattern, Lesson, LearnerChunkProgress, LearnerScenarioProgress, LearnerSkillProgress, LessonSession, LessonStepType, MasteryStatus, matchesTerm, NextAction, NextExercise, PronunciationResult, ReviewBand, ReviewSchedule, ReviewStatus, SELF_RATING_STEP_TYPES, UserProfile } from "@/lib/types";

export interface DashboardData {
  user: UserProfile;
  dueReviews: number;
  dueItemTexts: string[];
  recentAttempts: Attempt[];
  completedLessons: number;
  skillBalance: { reading: number; listening: number; speaking: number; writing: number };
  canDoStatements: CanDoStatement[];
  activeSession: LessonSession | null;
  /** Plain-language context for the active session so the dashboard can say
   *  exactly where the learner left off (lesson title + step progress). */
  activeLesson: { title: string; currentStep: number; totalSteps: number } | null;
  nextExercise: NextExercise | null;
}

/**
 * The single active session to resume for a user: the most-progressed one
 * (highest step index), ties broken by most-recently created. Returns null if
 * none. The dashboard ("resume where you left off") and startLesson both use
 * this, so they always agree on which session is "active" — avoiding the split
 * where the dashboard hid review sessions that startLesson would still resume.
 */
function pickActiveSession(state: AppState, userId: string): LessonSession | null {
  const actives = state.lessonSessions.filter(
    (s) => s.userId === userId && s.state === "active"
  );
  if (actives.length === 0) return null;
  return actives.reduce((best, s) => {
    if (s.currentStepIndex > best.currentStepIndex) return s;
    if (s.currentStepIndex === best.currentStepIndex && s.createdAt > best.createdAt) return s;
    return best;
  });
}

export function normalize(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:]/g, "")
    .replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

export function transcriptSimilarity(input: string, targets: string[]) {
  const normalizedInput = normalize(input);
  const comparisons = targets.map((target) => {
    const normalizedTarget = normalize(target);
    if (containsPhrase(normalizedInput, normalizedTarget)) {
      return { target, normalizedTarget, distance: 0, ratio: 0 };
    }
    const distance = levenshtein(normalizedInput, normalizedTarget);
    const maxLength = Math.max(normalizedInput.length, normalizedTarget.length, 1);
    return { target, normalizedTarget, distance, ratio: distance / maxLength };
  });
  return comparisons.sort((left, right) => left.ratio - right.ratio)[0];
}

export function firstMismatchSegment(input: string, target: string) {
  const originalInput = input.trim();
  const originalTarget = target.trim();
  const inputWords = originalInput.split(/\s+/);
  const targetWords = originalTarget.split(/\s+/);
  const maxWords = Math.max(inputWords.length, targetWords.length);

  for (let i = 0; i < maxWords; i += 1) {
    const inputWord = inputWords[i] ?? "";
    const targetWord = targetWords[i] ?? "";
    if (normalize(inputWord) !== normalize(targetWord)) {
      return {
        inputWord,
        targetWord,
        position: i + 1
      };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Four-strands derivation (Phase 3.1)
// ---------------------------------------------------------------------------

export type Strand = "meaning_input" | "meaning_output" | "language_focused" | "fluency";

export function exerciseStrands(ex: Exercise): Strand[] {
  const strands = new Set<Strand>();
  switch (ex.stepType) {
    case "input":
    case "comprehension_task":
      strands.add("meaning_input");
      break;
    case "production":
    case "transfer":
      strands.add("meaning_output");
      break;
    case "conversation":
      strands.add("meaning_output");
      strands.add("fluency");
      break;
    case "noticing":
    case "focus_on_form":
      strands.add("language_focused");
      break;
    case "controlled_practice":
      strands.add("language_focused");
      if (ex.pronunciationRef) strands.add("fluency");
      break;
    case "retrieval":
      strands.add("fluency");
      break;
    case "instruct":
      strands.add("language_focused");
      break;
    case "feedback":
    case "reflection":
      // uncounted
      break;
  }
  // Any exercise with pronunciationRef also gets language_focused (phonological form)
  if (ex.pronunciationRef) strands.add("language_focused");
  return Array.from(strands);
}

// ---------------------------------------------------------------------------
// Pronunciation scoring helper (Phase 2.7 / 4.3)
// ---------------------------------------------------------------------------

export const PRONUNCIATION_PASS_THRESHOLD = 80;

export function scorePronunciationAttempt(
  result: PronunciationResult
): { passes: boolean; weakWords: string[] } {
  const passes = result.scores.accuracy >= PRONUNCIATION_PASS_THRESHOLD;
  const weakWords = result.words
    .filter((w) => w.accuracy < PRONUNCIATION_PASS_THRESHOLD)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 3)
    .map((w) => w.word);
  return { passes, weakWords };
}

function todayIso(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString();
}

function inferBandFromScore(score: number): CEFRBand {
  if (score <= 1) return "Intro";
  if (score === 2) return "A1 Review";
  if (score === 3) return "A2 Consolidation";
  return "B1 Bridge";
}

const BAND_ORDER: CEFRBand[] = ["Intro", "A1 Review", "A2 Consolidation", "B1 Bridge"];

function completedLessonIds(state: AppState, userId: string): Set<string> {
  return new Set(
    state.lessonSessions
      .filter((s) => s.userId === userId && s.state === "completed")
      .map((s) => s.lessonId)
  );
}

function nextBandIfReady(state: AppState, user: { id: string; currentBand: CEFRBand }): CEFRBand | null {
  const idx = BAND_ORDER.indexOf(user.currentBand);
  const nextBand = BAND_ORDER[idx + 1];
  if (!nextBand) return null;
  const bandSectionIds = state.courseSections
    .filter((s) => s.cefrBand === user.currentBand)
    .map((s) => s.id);
  const bandLessons = state.lessons.filter(
    (l) => bandSectionIds.includes(l.sectionId) && l.published
  );
  if (!bandLessons.length) return null;
  const done = completedLessonIds(state, user.id);
  return bandLessons.every((l) => done.has(l.id)) ? nextBand : null;
}

function updateCanDoMastery(state: AppState, lesson: Lesson, done: Set<string>) {
  state.canDoStatements.forEach((cando) => {
    if (!cando.linkedSectionIds.includes(lesson.sectionId)) return;
    if (cando.masteryState === "secure") return;
    const linked = state.lessons.filter(
      (l) => cando.linkedSectionIds.includes(l.sectionId) && l.published
    );
    if (linked.every((l) => done.has(l.id))) {
      cando.masteryState = "secure";
    } else if (cando.masteryState === "not_started") {
      cando.masteryState = "in_progress";
    }
  });
}

function errorTypeForAttempt(input: string, exercise: Exercise): ErrorType {
  const value = normalize(input);
  if (!value) return "meaning";
  if (value.includes("heb") && exercise.expectedOutputs.some((item) => normalize(item).includes("ben"))) return "verb_form";
  if (value.startsWith("gisteren ik")) return "word_order";
  if (value.includes("de afspraak") && exercise.expectedOutputs.some((item) => normalize(item).includes("een afspraak"))) return "article";
  if (value.includes("goedemorge")) return "spelling";
  if (value.includes("jij")) return "register";
  if (value.split(" ").length < 2 && exercise.scoringMode === "rubric") return "meaning";
  // A near-miss of an accepted answer is a typo ("gegaant" for "gegaan"), using the
  // same length-aware tolerance as required terms (none for short words).
  // Also look inside a longer answer: fill-in steps submit the whole completed
  // sentence ("Haar kinderen zijn opgegroeit in België").
  const tokens = value.split(" ").filter(Boolean);
  const nearMiss = [...exercise.expectedOutputs, ...exercise.allowedVariants].some((answer) => {
    const target = normalize(answer);
    if (!target) return false;
    const size = target.split(" ").length;
    for (let i = 0; i + size <= tokens.length; i++) {
      const window = tokens.slice(i, i + size).join(" ");
      if (window !== target && levenshtein(window, target) <= allowedTypos(target)) return true;
    }
    return target !== value && levenshtein(value, target) <= allowedTypos(target);
  });
  if (nearMiss) return "spelling";
  return "vocabulary";
}

type ExerciseEvaluation = RubricEvaluation;

function buildTokenSet(text: string) {
  return new Set(
    normalize(text)
      .split(" ")
      .filter(Boolean)
  );
}

export const REQUIRED_TERM_GROUPS: Record<string, { label: string; alternatives: string[] }[]> = {
  "lesson-a1-home-focus_on_form": [
    { label: "ik woon", alternatives: ["ik woon"] },
    { label: "zij woont or hij woont", alternatives: ["zij woont", "hij woont"] }
  ],
  "lesson-a1-family-retrieval": [
    { label: "moeder", alternatives: ["moeder"] },
    { label: "vader", alternatives: ["vader"] },
    { label: "broer", alternatives: ["broer"] },
    { label: "zus", alternatives: ["zus"] }
  ],
  "lesson-a1-home-description-retrieval": [
    { label: "er is", alternatives: ["er is"] },
    { label: "er zijn", alternatives: ["er zijn"] }
  ],
  "lesson-a1-home-description-focus_on_form": [
    { label: "is", alternatives: ["is"] },
    { label: "zijn", alternatives: ["zijn"] }
  ],
  "lesson-a1-modals-retrieval": [
    { label: "kan", alternatives: ["kan"] },
    { label: "moet", alternatives: ["moet"] },
    { label: "wil", alternatives: ["wil"] }
  ],
  "lesson-a1-modals-controlled_practice": [
    { label: "kan", alternatives: ["kan"] },
    { label: "moet", alternatives: ["moet"] },
    { label: "wil", alternatives: ["wil"] }
  ],
  "lesson-a2-perfect-focus_on_form": [
    { label: "ben", alternatives: ["ben"] },
    { label: "gegaan", alternatives: ["gegaan"] }
  ],
  "lesson-a2-hebben-retrieval": [
    { label: "heb", alternatives: ["heb"] },
    { label: "gekocht", alternatives: ["gekocht"] }
  ],
  "lesson-a2-hebben-focus_on_form": [
    { label: "gewerkt", alternatives: ["gewerkt"] },
    { label: "gekocht", alternatives: ["gekocht"] },
    { label: "gekeken", alternatives: ["gekeken"] }
  ],
  "lesson-a2-hebben-controlled_practice": [
    { label: "heb", alternatives: ["heb"] },
    { label: "gekocht", alternatives: ["gekocht"] }
  ],
  "lesson-a2-conditional-retrieval": [
    { label: "ik zou graag", alternatives: ["ik zou graag"] },
    { label: "ik zou willen", alternatives: ["ik zou willen"] }
  ],
  "lesson-a2-mediation-controlled_practice": [
    { label: "Amara", alternatives: ["Amara"] },
    { label: "Senegal", alternatives: ["Senegal"] },
    { label: "Utrecht", alternatives: ["Utrecht"] },
    { label: "een appartement met een tuin", alternatives: ["een appartement met een tuin", "appartement met een tuin"] }
  ],
  "lesson-a1-family-controlled_practice": [
    { label: "possessive (mijn/zijn/haar)", alternatives: ["mijn", "zijn", "haar"] },
    { label: "family noun (broer/zus/moeder/vader)", alternatives: ["broer", "zus", "moeder", "vader"] }
  ],
  "lesson-bridge-connectors-controlled_practice": [
    { label: "omdat", alternatives: ["omdat"] }
  ],
  "lesson-bridge-connectors-retrieval": [
    { label: "omdat", alternatives: ["omdat"] },
    { label: "want", alternatives: ["want"] }
  ],
  "lesson-bridge-connectors-noticing": [
    { label: "omdat", alternatives: ["omdat"] },
    { label: "maar", alternatives: ["maar"] },
    { label: "want", alternatives: ["want"] },
    { label: "hoewel", alternatives: ["hoewel"] },
    { label: "dus", alternatives: ["dus"] }
  ],
  "lesson-bridge-connectors-focus_on_form": [
    { label: "omdat", alternatives: ["omdat"] },
    { label: "want", alternatives: ["want"] }
  ],
  "lesson-bridge-register-retrieval": [
    { label: "u", alternatives: ["u"] },
    { label: "jij or je", alternatives: ["jij", "je"] }
  ],
  "lesson-bridge-opinion-retrieval": [
    { label: "ik vind", alternatives: ["ik vind"] },
    { label: "volgens mij", alternatives: ["volgens mij"] },
    { label: "naar mijn mening or ik denk dat", alternatives: ["naar mijn mening", "ik denk dat"] }
  ],
  "lesson-bridge-opinion-noticing": [
    { label: "ik vind dat", alternatives: ["ik vind dat"] },
    { label: "volgens mij", alternatives: ["volgens mij"] },
    { label: "naar mijn mening", alternatives: ["naar mijn mening"] }
  ],
  "lesson-b1-professional-noticing": [
    { label: "in 2019", alternatives: ["in 2019", "2019"] },
    { label: "daarvoor", alternatives: ["daarvoor"] },
    { label: "op dit moment", alternatives: ["op dit moment"] }
  ],
  "lesson-b1-future-noticing": [
    { label: "van plan om", alternatives: ["van plan om"] },
    { label: "hoop", alternatives: ["hoop"] },
    { label: "droom ervan or plan om", alternatives: ["droom ervan", "plan om"] }
  ],
  "lesson-b1-health-controlled_practice": [
    { label: "kunt", alternatives: ["kunt"] },
    { label: "verzetten", alternatives: ["verzetten"] }
  ],
  "lesson-b1-transport-focus_on_form": [
    { label: "incheckt", alternatives: ["incheckt"] },
    { label: "zwart", alternatives: ["zwart"] }
  ],
  "lesson-b1-transport-controlled_practice": [
    { label: "inchecken", alternatives: ["inchecken"] },
    { label: "uitchecken", alternatives: ["uitchecken"] }
  ],
  "lesson-b1-culture-controlled_practice": [
    { label: "werd", alternatives: ["werd"] },
    { label: "geopend", alternatives: ["geopend"] }
  ],
  "lesson-b1-identity-focus_on_form": [
    { label: "eerst", alternatives: ["eerst"] },
    { label: "maar nu", alternatives: ["maar nu"] }
  ],
  "lesson-b1-integration-noticing": [
    { label: "situatie", alternatives: ["situatie"] },
    { label: "mening", alternatives: ["mening"] },
    { label: "actie", alternatives: ["actie"] }
  ],
  "lesson-a1-home-retrieval": [
    { label: "ik woon", alternatives: ["ik woon"] },
    { label: "Utrecht", alternatives: ["Utrecht", "utrecht"] }
  ],
  "lesson-b1-identity-retrieval": [
    { label: "opgegroeid", alternatives: ["opgegroeid"] },
    { label: "woon or ben opgegroeid", alternatives: ["woon", "ben opgegroeid"] }
  ],
  "lesson-a1-word-order-retrieval": [
    { label: "Gisteren", alternatives: ["gisteren"] },
    { label: "werkte ik or heb ik gewerkt", alternatives: ["werkte ik", "heb ik gewerkt"] }
  ],
  "lesson-a2-mediation-retrieval": [
    { label: "hij heeft or zij is", alternatives: ["hij heeft", "zij is"] }
  ],
  "lesson-b1-origins-retrieval": [
    { label: "opgegroeid", alternatives: ["opgegroeid"] }
  ],
  "lesson-b1-future-retrieval": [
    { label: "van plan", alternatives: ["van plan"] },
    { label: "om te", alternatives: ["om te"] }
  ],
  "lesson-b1-mediation-retrieval": [
    { label: "werkzaam als", alternatives: ["werkzaam als"] },
    { label: "is leraar or is werkzaam", alternatives: ["is leraar", "is werkzaam"] }
  ],
  "lesson-b1-ipa-retrieval": [
    { label: "werk als or woon in", alternatives: ["werk als", "woon in", "ben van plan", "hou van"] }
  ],
  "lesson-b1-services-retrieval": [
    { label: "bij de balie or balie", alternatives: ["bij de balie", "balie"] }
  ],
  "lesson-b1-health-retrieval": [
    { label: "ik moet mijn afspraak", alternatives: ["ik moet mijn afspraak"] },
    { label: "verzetten", alternatives: ["verzetten"] }
  ],
  "lesson-b1-transport-retrieval": [
    { label: "overstappen or ander vervoer", alternatives: ["overstappen", "ander vervoer", "wisselen"] }
  ],
  "lesson-b1-conflict-retrieval": [
    { label: "ik denk dat or ik had begrepen", alternatives: ["ik denk dat", "ik had begrepen"] }
  ],
  "lesson-b1-opinion-retrieval": [
    { label: "volgens mij", alternatives: ["volgens mij"] },
    { label: "ik vind dat", alternatives: ["ik vind dat"] },
    { label: "naar mijn mening", alternatives: ["naar mijn mening"] }
  ],
  "lesson-b1-integration-retrieval": [
    { label: "er is een probleem or er is sprake van", alternatives: ["er is een probleem", "er is sprake van"] }
  ],
  "lesson-pronunciation-sounds-retrieval": [
    { label: "hoe gaat het", alternatives: ["hoe gaat het"] },
    { label: "goedemorgen or goedemiddag", alternatives: ["goedemorgen", "goedemiddag"] }
  ]
};

/**
 * True when `phrase` occurs in `value` as whole words (both already normalised).
 * Plain substring matching accepted "hebben" for "ben" and "gegaant" for "gegaan".
 */
export function containsPhrase(value: string, phrase: string): boolean {
  if (!phrase) return false;
  return ` ${value} `.includes(` ${phrase} `);
}

/**
 * Spelling tolerance for a near-miss word: none for short words (where one or two
 * letters change the word, e.g. "heb" vs "ben"), one edit up to 6 letters, two beyond.
 */
function allowedTypos(word: string): number {
  if (word.length <= 4) return 0;
  if (word.length <= 6) return 1;
  return 2;
}

/**
 * A fill-in with several blanks whose answers map one per blank: every blank
 * must hold its own answer. Matching any one listed answer let half-right
 * answers through ("een duurzame wijk … een duurzame gebied" passed).
 */
/**
 * What the learner put in each blank: read from the whole sentence, or from the
 * missing words typed on their own (split using the first accepted answer's length).
 */
function gapValues(exercise: Exercise, input: string): string[] | undefined {
  const fromSentence = filledGaps(exercise.prompt, input);
  if (fromSentence) return fromSentence;
  const gaps = exercise.gapAnswers ?? [];
  const words = normalize(input).split(" ").filter(Boolean);
  const lengths = gaps.map((alts) => normalize(alts[0]).split(" ").length);
  if (words.length !== lengths.reduce((a, b) => a + b, 0)) return undefined;
  let at = 0;
  return lengths.map((n) => words.slice(at, (at += n)).join(" "));
}

function evaluateBlanks(input: string, exercise: Exercise): ExerciseEvaluation | null {
  const gaps = exercise.gapAnswers;
  if (!gaps || gaps.length < 2 || gaps.length !== extractClozeTemplate(exercise.prompt).length - 1) return null;
  const accepted = gaps.map((alts) => alts.map(normalize));
  const values = gapValues(exercise, input)?.map(normalize);
  if (!values) return null;
  // "duurzame" for "duurzaam" is within typo distance but is the ending the step teaches.
  const stem = (word: string) => word.replace(/(?:en|e)$/, "").replace(/([aeiou])\1/g, "$1");
  const verdicts = values.map((value, i) =>
    accepted[i].includes(value) ? "right"
      : accepted[i].some((a) => stem(value) === stem(a)) ? "wrong"
      : accepted[i].some((a) => levenshtein(value, a) <= allowedTypos(a)) ? "typo" : "wrong");
  if (verdicts.every((v) => v === "right")) {
    return { correctnessScore: 1, communicativeSuccess: true, targetError: "none", gradingSource: "deterministic" };
  }
  const onlyTypos = verdicts.every((v) => v !== "wrong");
  return {
    correctnessScore: onlyTypos ? 0.7 : 0.35,
    communicativeSuccess: false,
    targetError: onlyTypos ? "spelling" : "vocabulary",
    gradingSource: "deterministic",
  };
}

function evaluateRequiredTerms(input: string, exercise: Exercise): ExerciseEvaluation | null {
  const groups = REQUIRED_TERM_GROUPS[exercise.id];
  if (!groups) return null;

  const value = normalize(input);
  const inputWords = value.split(" ").filter(Boolean);

  const missing = groups.filter((group) =>
    !group.alternatives.some((alternative) => containsPhrase(value, normalize(alternative)))
  );

  if (!missing.length) {
    return {
      correctnessScore: 1,
      communicativeSuccess: true,
      targetError: "none",
      gradingSource: "deterministic",
      explanation: `You included all required parts: ${groups.map((group) => group.label).join(", ")}.`
    };
  }

  // Fuzzy pass: check if any "missing" group is a near-miss (spelling error, levenshtein ≤ 2 per word).
  function fuzzyMatchesAlternative(alternative: string): boolean {
    const altWords = normalize(alternative).split(" ").filter(Boolean);
    return altWords.every((altWord) =>
      inputWords.some((inputWord) => levenshtein(inputWord, altWord) <= allowedTypos(altWord))
    );
  }
  const trulyMissing = missing.filter(
    (group) => !group.alternatives.some((alt) => fuzzyMatchesAlternative(alt))
  );
  const nearMisses = missing.filter(
    (group) => group.alternatives.some((alt) => fuzzyMatchesAlternative(alt))
  );

  if (trulyMissing.length === 0) {
    const corrections = nearMisses.map((group) => group.alternatives[0]).join(", ");
    return {
      correctnessScore: 0.75,
      communicativeSuccess: true,
      targetError: "spelling",
      gradingSource: "deterministic",
      hint: `Almost right. Check the spelling: ${corrections}.`,
      explanation: `You have all the required parts, but check the spelling of: ${nearMisses.map((g) => g.label).join(", ")}.`
    };
  }

  const presentCount = groups.length - missing.length;
  const hintParts = [
    trulyMissing.length > 0 ? `Add: ${trulyMissing.map((g) => g.label).join(", ")}.` : "",
    nearMisses.length > 0 ? `Check spelling: ${nearMisses.map((g) => g.alternatives[0]).join(", ")}.` : "",
  ].filter(Boolean).join(" ");
  return {
    correctnessScore: presentCount > 0 ? 0.55 : 0.2,
    communicativeSuccess: presentCount > 0,
    targetError: presentCount > 0 ? "vocabulary" : errorTypeForAttempt(input, exercise),
    gradingSource: "deterministic",
    hint: hintParts,
    explanation: `This task asks for multiple specific parts. Your answer is missing: ${trulyMissing.map((g) => g.label).join(", ")}.`
  };
}

function hasKnownGreeting(value: string) {
  const greetings = ["goedemorgen", "goedendag", "goedenavond", "hallo", "dag", "hoi"];
  const words = normalize(value).split(" ").filter(Boolean);
  const match = greetings
    .map((greeting) => {
      const bestDistance = words.reduce((best, word) => Math.min(best, levenshtein(word, greeting)), Infinity);
      return {
        greeting,
        bestDistance
      };
    })
    .sort((left, right) => left.bestDistance - right.bestDistance)[0];

  if (!match) {
    return { matched: false as const };
  }

  if (match.bestDistance === 0) {
    return { matched: true as const, targetError: "none" as ErrorType };
  }

  if (match.bestDistance === 1) {
    return {
      matched: true as const,
      targetError: "spelling" as ErrorType,
      correctionNote: `Your greeting is almost right. The standard form is '${match.greeting}'.`
    };
  }

  return { matched: false as const };
}

function evaluateRubricDeterministically(input: string, exercise: Exercise): ExerciseEvaluation {
  const value = normalize(input);
  const tokens = buildTokenSet(value);
  const expectedTokens = buildTokenSet(exercise.expectedOutputs[0] ?? "");
  const overlap = [...expectedTokens].filter((token) => tokens.has(token)).length;
  const overlapRatio = expectedTokens.size ? overlap / expectedTokens.size : 0;
  const greetingMatch = exercise.prompt.toLowerCase().includes("greeting") ? hasKnownGreeting(input) : { matched: false as const };
  const hasQuestion = value.includes("hoe gaat het") || value.includes("hoe is het") || value.includes("alles goed");
  const wordCount = value.split(" ").filter(Boolean).length;

  if (greetingMatch.matched && hasQuestion) {
    return {
      correctnessScore: greetingMatch.targetError === "spelling" ? 0.84 : 0.94,
      communicativeSuccess: true,
      targetError: greetingMatch.targetError,
      gradingSource: "deterministic",
      hint: greetingMatch.targetError === "spelling" ? "Good structure. Clean up the greeting spelling once." : undefined,
      explanation:
        greetingMatch.targetError === "spelling"
          ? "You completed the task clearly, but the greeting spelling needs a small correction."
          : "You completed the task clearly with a greeting and a follow-up question.",
      correctionNote: "correctionNote" in greetingMatch ? greetingMatch.correctionNote : undefined
    };
  }

  if (["production", "transfer", "reflection"].includes(exercise.stepType) && wordCount >= 6) {
    return {
      correctnessScore: 0.84,
      communicativeSuccess: true,
      targetError: "none",
      gradingSource: "deterministic",
      explanation: "Your answer is long enough to complete this open task. A live rubric check can give more detailed language feedback."
    };
  }

  if (overlapRatio >= 0.6 || value.split(" ").length >= 4) {
    return {
      correctnessScore: overlapRatio >= 0.6 ? 0.82 : 0.7,
      communicativeSuccess: true,
      targetError: overlapRatio >= 0.6 ? "none" : "meaning",
      gradingSource: "deterministic",
      hint: overlapRatio >= 0.6 ? undefined : exercise.hint,
      explanation:
        overlapRatio >= 0.6
          ? "You covered most of the target meaning, even if your wording differs from the model."
          : "The answer is on task, but it does not yet clearly hit all parts of the prompt."
    };
  }

  return {
    correctnessScore: 0.2,
    communicativeSuccess: false,
    targetError: errorTypeForAttempt(input, exercise),
    gradingSource: "deterministic"
  };
}

export function scoreVariantAttempt(
  exerciseId: string,
  input: string,
  expectedOutputs: string[],
  allowedVariants: string[]
): { correct: boolean; reason?: string } {
  const value = normalize(input);
  const exact = expectedOutputs.some((output) => normalize(output) === value);
  const variant = allowedVariants.some((output) => containsPhrase(value, normalize(output)));
  // Check REQUIRED_TERM_GROUPS if entry exists for this exercise
  const groups = REQUIRED_TERM_GROUPS[exerciseId];
  if (groups) {
    const missing = groups.filter(
      (group) => !group.alternatives.some((alt) => containsPhrase(value, normalize(alt)))
    );
    return {
      correct: missing.length === 0,
      reason: missing.length ? `Missing: ${missing.map((g) => g.label).join(", ")}` : undefined,
    };
  }
  return { correct: exact || variant };
}

export function evaluateExerciseDeterministically(input: string, exercise: Exercise): ExerciseEvaluation {
  if (exercise.interactionMode === "matching" && exercise.matchingPairs) {
    const submittedMap = new Map<string, string>();
    input
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .forEach((entry) => {
        const [left, right] = entry.split(">").map((part) => normalize(part));
        if (left && right) submittedMap.set(left, right);
      });
    const correctMap = new Map(
      exercise.matchingPairs.map((p) => [normalize(p.leftText), normalize(p.rightText)])
    );
    const mismatched: string[] = [];
    const missing: string[] = [];
    correctMap.forEach((right, left) => {
      const submittedRight = submittedMap.get(left);
      if (!submittedRight) missing.push(`${left} → ${right}`);
      else if (submittedRight !== right) mismatched.push(`${left} → ${submittedRight} (should be ${right})`);
    });
    const allMatch = mismatched.length === 0 && missing.length === 0 && submittedMap.size === correctMap.size;
    return {
      correctnessScore: allMatch ? 1 : 0.3,
      communicativeSuccess: allMatch,
      targetError: allMatch ? "none" : "vocabulary",
      gradingSource: "deterministic",
      hint: allMatch
        ? undefined
        : mismatched.length
          ? `Mis-paired: ${mismatched.join("; ")}.`
          : `Missing: ${missing.join("; ")}.`,
      explanation: allMatch
        ? "All pairs correct."
        : `Correct pairs: ${exercise.matchingPairs.map((p) => `${p.leftText} → ${p.rightText}`).join("; ")}.`,
    };
  }
  if (exercise.interactionMode === "tap_sound_match" && exercise.correctTokens) {
    const selected = new Set(
      input
        .split(",")
        .map((token) => normalize(token))
        .filter(Boolean)
    );
    const correct = new Set(exercise.correctTokens.map(normalize));
    const sameSize = selected.size === correct.size;
    const allMatch = sameSize && [...correct].every((token) => selected.has(token));
    const missing = [...correct].filter((token) => !selected.has(token));
    const extras = [...selected].filter((token) => !correct.has(token));
    return {
      correctnessScore: allMatch ? 1 : 0.3,
      communicativeSuccess: allMatch,
      targetError: allMatch ? "none" : "vocabulary",
      gradingSource: "deterministic",
      hint: allMatch
        ? undefined
        : missing.length
          ? `Missed: ${missing.join(", ")}.`
          : `Extra: ${extras.join(", ")}.`,
      explanation: allMatch
        ? exercise.soundCuePhonemeIpa
          ? "All words containing the target sound were selected."
          : "Goed — je hebt ze allemaal gevonden."
        : exercise.soundCuePhonemeIpa
          ? `Target words: ${exercise.correctTokens.join(", ")}.`
          : `De juiste uitdrukkingen: ${exercise.correctTokens.join(", ")}.`,
    };
  }
  const value = normalize(input);
  const exact = exercise.expectedOutputs.some((output) => normalize(output) === value);
  const variant = exercise.allowedVariants.some((output) => containsPhrase(value, normalize(output)));

  const blanksResult = exercise.scoringMode === "rubric" ? null : evaluateBlanks(input, exercise);
  if (blanksResult) {
    return blanksResult;
  }

  const requiredTermsResult = evaluateRequiredTerms(input, exercise);
  if (requiredTermsResult) {
    return requiredTermsResult;
  }

  if (exercise.interactionMode === "listen_type" && exercise.transcript) {
    const similarity = transcriptSimilarity(input, exercise.expectedOutputs);
    if (similarity.ratio === 0) {
      return {
        correctnessScore: 1,
        communicativeSuccess: true,
        targetError: "none" as ErrorType,
        gradingSource: "deterministic"
      };
    }
    if (similarity.ratio <= 0.18) {
      return {
        correctnessScore: 0.86,
        communicativeSuccess: true,
        targetError: "spelling" as ErrorType,
        gradingSource: "deterministic"
      };
    }
    return {
      correctnessScore: 0.35,
      communicativeSuccess: false,
      targetError: errorTypeForAttempt(input, exercise),
      gradingSource: "deterministic"
    };
  }

  if (exercise.id.endsWith("-feedback")) {
    // Fallback only (the AI grades revisions against the revised task): at least
    // a couple of real words, so "asdfghjk" no longer passes.
    const looksLikeARevision = value.length >= 8 && value.split(" ").filter((w) => w.length > 1).length >= 2;
    return {
      correctnessScore: looksLikeARevision ? 1 : 0.4,
      communicativeSuccess: looksLikeARevision,
      targetError: looksLikeARevision ? "none" : ("meaning" as ErrorType),
      gradingSource: "deterministic"
    };
  }

  if (exercise.scoringMode === "exact") {
    return { correctnessScore: exact ? 1 : 0.2, communicativeSuccess: exact, targetError: exact ? "none" : errorTypeForAttempt(input, exercise), gradingSource: "deterministic" };
  }

  if (exercise.scoringMode === "variant") {
    return { correctnessScore: exact || variant ? 1 : 0.35, communicativeSuccess: exact || variant, targetError: exact || variant ? "none" : errorTypeForAttempt(input, exercise), gradingSource: "deterministic" };
  }

  return evaluateRubricDeterministically(input, exercise);
}

/**
 * The quick checker only knows the listed answers, so it rejected valid word
 * orders ("Gisteren is ze naar school gegaan.") and misdiagnosed errors. When it
 * rejects a sentence-length answer on a sentence task, let the AI grader decide.
 * Passing answers never cost an AI call; dictation stays exact.
 */
// Same words in the same order, each within its own typo allowance. A whole-
// sentence edit distance would accept a swapped short word ("je" for "uw").
function matchesAcceptedAnswer(input: string, exercise: Exercise): boolean {
  const value = normalize(input).split(" ").filter(Boolean);
  return [...exercise.expectedOutputs, ...exercise.allowedVariants].some((answer) => {
    const target = normalize(answer).split(" ").filter(Boolean);
    return target.length > 0 && target.length === value.length &&
      target.every((word, i) => levenshtein(value[i], word) <= allowedTypos(word));
  });
}

/**
 * Whether the quick checker's verdict on a written answer needs the AI grader.
 * - A rejected sentence answer is re-checked (valid word orders and
 *   alternatives the answer list doesn't contain).
 * - A sentence that passed only because it contains the key words, and is not
 *   itself an accepted answer, is confirmed: key words say nothing about word
 *   order or grammar ("…maar nu ik woon…" contains "woon").
 */
export function shouldAskAiToRecheck(exercise: Exercise, input: string, quick: ExerciseEvaluation): boolean {
  if (exercise.scoringMode === "rubric") return false; // already AI-graded
  if (exercise.stepType === "feedback" || exercise.stepType === "reflection") return false;
  const mode = exercise.interactionMode;
  if (mode === "listen_type" || mode === "matching" || mode === "tap_sound_match") return false;
  const words = (text: string) => normalize(text).split(" ").filter(Boolean).length;
  const passed = quick.communicativeSuccess && quick.correctnessScore >= 0.8;
  if (passed) return words(input) >= 4 && !matchesAcceptedAnswer(input, exercise);
  if (words(input) < 3) return false;
  // A free-written answer (not a fill-in) can be right without the listed key
  // words: a definition of "overstappen" in the learner's own words.
  if (!exercise.prompt.includes("___") && words(input) >= 4) return true;
  return [...exercise.expectedOutputs, ...exercise.allowedVariants].some((answer) => words(answer) >= 3);
}

function quoteList(terms: string[]): string {
  const quoted = terms.map((t) => `“${displayTerm(t)}”`);
  return quoted.length <= 1 ? quoted.join("") : `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`;
}

/**
 * When an exercise explicitly requires words (Exercise.requiredTerms), a missing
 * one fails the attempt, and the feedback must say so in plain words rather than
 * leave the learner guessing (a correct "…gefietst" answer was just told to use
 * "gegaan"). Leaves results without missing terms untouched.
 */
export function enforceRequiredTerms(result: ExerciseEvaluation, exercise: Exercise, input: string): ExerciseEvaluation {
  const terms = exercise.requiredTerms ?? [];
  // The AI grader is told to accept inflected and split forms ("heeft
  // Neerlandistiek gestudeerd"), so its confirmation counts as use.
  const confirmed = new Set(result.confirmedTerms ?? []);
  const missing = terms.filter((term) => !matchesTerm(term, input) && !confirmed.has(term));
  if (!missing.length) return result;
  const note = `This exercise asks you to use ${quoteList(missing)}, and your answer doesn't include ${missing.length === 1 ? "it" : "them"}.`;
  const passed = result.communicativeSuccess && result.correctnessScore >= 0.8;
  if (passed) {
    return {
      ...result,
      correctnessScore: Math.min(result.correctnessScore, 0.6),
      targetError: "vocabulary",
      hint: `${note} Otherwise your Dutch works.`,
    };
  }
  return { ...result, hint: result.hint ? `${note} ${result.hint}` : note };
}

/**
 * A revision ("feedback") step asks the learner to improve their previous answer.
 * Its own content only says "revise", so grade it as the task it revises.
 */
export function revisionExercise(revision: Exercise, revised: Exercise): Exercise {
  return {
    ...revised,
    id: revision.id,
    lessonId: revision.lessonId,
    stepType: "feedback",
    explanation: undefined,
    tutorNote: `This is the learner's revision of their answer to this task, after feedback. Grade the revision against the task.${revised.tutorNote ? ` ${revised.tutorNote}` : ""}`,
  };
}

const READING_STEPS: ReadonlySet<LessonStepType> = new Set(["input", "comprehension_task"]);

/**
 * The text a reading question is about: the step's own passage, else the
 * lesson's first passage (comprehension tasks ask about the input step's text).
 */
export function readingPassageFor(exercise: Exercise, lesson: Lesson | undefined, exercises: Exercise[]): string | undefined {
  if (!READING_STEPS.has(exercise.stepType)) return undefined;
  if (exercise.passageText) return exercise.passageText;
  for (const id of lesson?.exerciseIds ?? []) {
    const text = exercises.find((e) => e.id === id)?.passageText;
    if (text) return text;
  }
  return undefined;
}

const PRACTISE_STEPS: ReadonlySet<LessonStepType> = new Set(["retrieval", "focus_on_form", "controlled_practice"]);

/**
 * A practice step exists to drill one chunk. If the grader's own correction is
 * what puts that chunk into the answer ("komt oorspronkelijk van → uit Polen"),
 * the learner missed the point of the step, however readable the answer was.
 */
export function enforceTargetForm(result: ExerciseEvaluation, exercise: Exercise, input: string): ExerciseEvaluation {
  const passed = result.communicativeSuccess && result.correctnessScore >= 0.8;
  if (!passed || !result.errors?.length || !PRACTISE_STEPS.has(exercise.stepType)) return result;
  const chunks = [...exercise.expectedOutputs, ...exercise.allowedVariants]
    .map(normalize)
    .filter((chunk) => chunk.split(" ").length >= 2);
  const before = normalize(input);
  // The learner used the practised chunk in some accepted form: a correction
  // elsewhere ("Polan → Polen") is not about the target.
  if (chunks.some((chunk) => containsPhrase(before, chunk))) return result;
  const restoresChunk = result.errors.some(({ error, correction }) => {
    if (!input.includes(error)) return false;
    const after = normalize(input.replace(error, correction));
    return chunks.some((chunk) => containsPhrase(after, chunk) && !containsPhrase(before, chunk));
  });
  if (!restoresChunk) return result;
  return {
    ...result,
    communicativeSuccess: false,
    correctnessScore: Math.min(result.correctnessScore, 0.6),
    targetError: result.targetError === "none" ? "vocabulary" : result.targetError,
  };
}

type EvaluateOpts = { userId?: string; revisedExercise?: Exercise };

async function evaluateExercise(input: string, exercise: Exercise, opts?: EvaluateOpts): Promise<ExerciseEvaluation> {
  const result = await evaluateExerciseInner(input, exercise, opts);
  if (exercise.stepType === "reflection" || exercise.stepType === "feedback") return result;
  return enforceRequiredTerms(enforceTargetForm(result, exercise, input), exercise, input);
}

async function evaluateExerciseInner(input: string, exercise: Exercise, opts?: EvaluateOpts): Promise<ExerciseEvaluation> {
  if (exercise.interactionMode === "tap_sound_match" || exercise.interactionMode === "matching") {
    return evaluateExerciseDeterministically(input, exercise);
  }
  if (exercise.stepType === "feedback" && opts?.revisedExercise?.scoringMode === "rubric") {
    try {
      const graded = await evaluateRubricWithAnthropic(
        revisionExercise(exercise, opts.revisedExercise),
        input,
        opts.userId ? { userId: opts.userId } : undefined
      );
      if (graded) return graded;
    } catch (err) {
      console.error("[grading] revision grading failed, falling back to deterministic:", err);
    }
    return evaluateExerciseDeterministically(input, exercise);
  }
  if (exercise.scoringMode !== "rubric" && exercise.stepType !== "reflection" && exercise.stepType !== "feedback") {
    const quick = evaluateExerciseDeterministically(input, exercise);
    if (!shouldAskAiToRecheck(exercise, input, quick)) return quick;
    try {
      const recheck = await evaluateRubricWithAnthropic(exercise, input, opts?.userId ? { userId: opts.userId } : undefined);
      if (recheck) return recheck;
    } catch (err) {
      console.error("[grading] AI re-check failed, keeping the quick result:", err);
    }
    return quick;
  }
  if (exercise.stepType === "reflection") {
    // A reflection is acknowledged, not graded ("any answer counts").
    try {
      const reply = await respondToReflection(exercise, input, opts?.userId ? { userId: opts.userId } : undefined);
      if (reply) return reply;
    } catch (err) {
      console.error("[grading] reflection reply failed, falling back to deterministic:", err);
    }
    return evaluateExerciseDeterministically(input, exercise);
  }
  if (exercise.scoringMode === "rubric" && exercise.stepType !== "feedback") {
    try {
      const rubricResult = await evaluateRubricWithAnthropic(exercise, input, opts?.userId ? { userId: opts.userId } : undefined);
      if (rubricResult) {
        return rubricResult;
      }
      console.warn("[grading] Anthropic returned null — no API key configured, falling back to deterministic");
    } catch (err) {
      console.error("[grading] Anthropic call failed, falling back to deterministic:", err);
      return evaluateExerciseDeterministically(input, exercise);
    }
  }

  return evaluateExerciseDeterministically(input, exercise);
}

/**
 * Build spans from a structured errors array returned by the grader.
 * Exported for unit testing.
 */
export function buildAnnotatedSpans(
  original: string,
  errors: Array<{ error: string; correction: string }>,
): FeedbackEvent["annotatedAnswer"] | undefined {
  type Match = { start: number; end: number; correction: string };
  const matches: Match[] = [];
  const lowerOriginal = original.toLowerCase();

  for (const { error, correction } of errors) {
    const lowerError = error.toLowerCase();
    const idx = lowerOriginal.indexOf(lowerError);
    if (idx === -1) continue;
    const end = idx + error.length;
    if (matches.some((m) => idx < m.end && end > m.start)) continue; // skip overlaps
    matches.push({ start: idx, end, correction });
  }

  if (matches.length === 0) return undefined;
  matches.sort((a, b) => a.start - b.start);

  type Span = NonNullable<FeedbackEvent["annotatedAnswer"]>["spans"][number];
  const spans: Span[] = [];
  let pos = 0;
  for (const match of matches) {
    if (match.start > pos) spans.push({ text: original.slice(pos, match.start), status: "ok" });
    spans.push({ text: original.slice(match.start, match.end), status: "issue", suggestion: match.correction });
    pos = match.end;
  }
  if (pos < original.length) spans.push({ text: original.slice(pos), status: "ok" });

  return { original, spans };
}

function buildAnnotatedAnswer(_exercise: Exercise, result: ExerciseEvaluation, learnerInput: string, correctionNote?: string): FeedbackEvent["annotatedAnswer"] | undefined {
  const original = learnerInput.trim();
  if (!original) return undefined;

  // Prefer structured errors from the grader — no regex fragility
  if (result.errors?.length) {
    return buildAnnotatedSpans(original, result.errors);
  }

  if (result.targetError === "none") return undefined;

  // Fallback: extract from correctionNote text (listen_type spelling mismatches)
  if (!correctionNote) return undefined;
  const quotedMismatch = correctionNote.match(/(?:wrote|You wrote) '([^']+)'.*'(?:correct form is |standard form is )?([^']+)'/i);
  const issueText = quotedMismatch?.[1];
  const suggestion = quotedMismatch?.[2];
  if (!issueText) return undefined;

  const words = original.split(/(\s+)/);
  let marked = false;
  const spans = words.map((word) => {
    if (!marked && normalize(word) === normalize(issueText)) {
      marked = true;
      return { text: word, status: "issue" as const, suggestion };
    }
    return { text: word, status: "ok" as const };
  });

  return marked ? { original, spans } : undefined;
}

function extractAnthropicCorrectionNote(explanation?: string) {
  if (!explanation) return undefined;
  const quotedPair = explanation.match(/'([^']+)'\s+should be\s+'([^']+)'/i);
  if (quotedPair) {
    return `You wrote '${quotedPair[1]}'. The correct form is '${quotedPair[2]}'.`;
  }
  return undefined;
}

function trimAnthropicExplanation(explanation?: string) {
  if (!explanation) return undefined;
  return explanation
    .replace(/\s*Minor error:\s*'[^']+'\s+should be\s+'[^']+'\s*\([^)]*\)\.?\s*/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeAnthropicFeedback(result: ExerciseEvaluation): ExerciseEvaluation {
  if (result.gradingSource !== "anthropic") return result;
  const correctionNote = result.correctionNote ?? extractAnthropicCorrectionNote(result.explanation);
  const explanation = trimAnthropicExplanation(result.explanation);

  if (correctionNote && result.targetError === "none") {
    return {
      ...result,
      targetError: "spelling",
      correctionNote,
      explanation: explanation || result.explanation
    };
  }

  return {
    ...result,
    correctionNote,
    explanation: explanation || result.explanation
  };
}

/**
 * The values a learner put in a fill-in's gaps. A cloze answer arrives as the
 * whole filled-in sentence, so the template around the gaps is stripped off.
 * Returns undefined when the answer does not follow the template.
 */
export function filledGaps(prompt: string, learnerInput: string): string[] | undefined {
  const input = learnerInput.trim().replace(/\s+/g, " ");
  const template = extractClozeTemplate(prompt);
  if (!input || template.length < 2) return undefined;
  const escape = (part: string) => part.trim().replace(/\s+/g, " ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${template.map(escape).join("\\s*(.*?)\\s*")}$`, "i");
  const filled = input.match(pattern)?.slice(1).map((value) => value.trim());
  // An empty gap counts (as a wrong answer), but an answer with nothing filled in does not follow the template.
  return filled?.some(Boolean) ? filled : undefined;
}

/**
 * What the learner typed into a short gap, for naming it in feedback; a bare
 * answer of up to three words is used as it is.
 */
export function wordsTypedInGaps(prompt: string, learnerInput: string): string | undefined {
  const input = learnerInput.trim().replace(/\s+/g, " ");
  if (!input) return undefined;
  const filled = filledGaps(prompt, input);
  if (filled) {
    const words = filled.filter(Boolean).join(" … ");
    return words.split(/\s+/).length <= 4 ? words : undefined;
  }
  return input.split(" ").length <= 3 ? input : undefined;
}

export function buildFeedback(exercise: Exercise, resultInput: ExerciseEvaluation, learnerInput: string): Omit<FeedbackEvent, "id" | "attemptId"> {
  const result = normalizeAnthropicFeedback(resultInput);
  // Feedback priority (plan Â§8.2):
  // 1. meaning-blocking â†’ clarification prompt
  // 2. lesson-target form error â†’ metalinguistic prompt
  // 3. recurring profile error â†’ recast
  // 4. other â†’ brief explanation
  // A reflection is the learner's own thoughts ("any answer counts"): it can
  // carry tips, but it never blocks progress with a retry.
  const isReflection = exercise.stepType === "reflection";
  // Reading questions test understanding: only a wrong understanding asks for a
  // retry; grammar slips in a right answer are tips.
  const isReading = READING_STEPS.has(exercise.stepType);
  const retryRequested = isReflection
    ? false
    : isReading
      ? result.targetError === "meaning" || !result.communicativeSuccess
    : result.targetError === "meaning"
      ? true
      : !result.communicativeSuccess || result.correctnessScore < 0.8;
  const nextAction: NextAction = isReflection
    ? "advance"
    : result.targetError === "meaning"
    ? "mini_lesson"
    : retryRequested
      ? result.targetError === "vocabulary"
        ? "mini_lesson"
        : "retry"
      : "advance";

  const fallbackHint = result.hint ?? exercise.hint ?? "Try again and focus on the target form from the prompt.";
  // With one answer per blank, name only the blanks the learner got wrong.
  const gaps = filledGaps(exercise.prompt, learnerInput);
  const wrongGaps = gaps && exercise.gapAnswers && gaps.length === exercise.gapAnswers.length
    ? gaps.filter((value, i) => !exercise.gapAnswers![i].some((a) => normalize(a) === normalize(value)))
    : undefined;
  const missedWord = wrongGaps?.length ? wrongGaps.filter(Boolean).join(" … ") || undefined : wordsTypedInGaps(exercise.prompt, learnerInput);
  const explanationMap: Record<ErrorType, string> = {
    verb_form: "Check the verb form or auxiliary. This lesson is targeting accurate tense building.",
    word_order: "Move the verb earlier in the clause after the opening phrase.",
    article: "Recheck the noun phrase and article choice.",
    spelling: exercise.interactionMode === "listen_type"
      ? "You heard it correctly overall, but there is a small spelling mistake in the transcription."
      : missedWord
      ? `“${missedWord}” is nearly right: check the spelling.`
      : "The meaning is close, but the written form needs a small correction.",
    register: "The message works, but the tone is less natural for the context.",
    vocabulary: missedWord
      ? `“${missedWord}” isn’t what this gap needs. Read the hint, then try again.`
      : "Use the word or phrase the task asks for.",
    meaning: "The message isn't clear enough to act on. Can you say the same thing in a different way, or add more detail?",
    none: result.explanation ?? exercise.explanation ?? ""
  };

  const correctionNote =
    result.correctionNote
      ? result.correctionNote
      : result.targetError === "spelling" && exercise.interactionMode === "listen_type"
      ? (() => {
          const mismatch = firstMismatchSegment(learnerInput, exercise.expectedOutputs[0] ?? "");
          if (!mismatch) return undefined;
          if (!mismatch.inputWord) {
            return `You missed word ${mismatch.position}. The correct word is '${mismatch.targetWord}'.`;
          }
          if (!mismatch.targetWord) {
            return `You added an extra word at position ${mismatch.position}: '${mismatch.inputWord}'.`;
          }
          return `You wrote '${mismatch.inputWord}'. The correct form is '${mismatch.targetWord}'.`;
        })()
      : undefined;

  const explanation = result.explanation ?? explanationMap[result.targetError];

  const annotatedAnswer = buildAnnotatedAnswer(exercise, { ...result, explanation }, learnerInput, correctionNote);
  // The answer can pass (no retry) yet still carry a flagged correction. Saying a
  // flat "Correct." next to a visible struck-through fix reads as contradictory, so
  // acknowledge the pass and frame the correction as a next-time improvement instead.
  const passedWithCorrection = Boolean(correctionNote || annotatedAnswer);

  return {
    gradingSource: result.gradingSource,
    hint: retryRequested
      ? result.targetError === "spelling" && exercise.interactionMode === "listen_type"
        ? "Almost right. Listen again and correct the spelling."
        : fallbackHint
      : isReflection
        ? "Thanks for reflecting."
        : passedWithCorrection
          ? "You can move on. Here’s what to work on next."
          : "Correct.",
    retryRequested,
    modelAnswer: exercise.exampleAnswer ?? exercise.expectedOutputs[0] ?? "Model answer unavailable.",
    explanation,
    correctionNote,
    annotatedAnswer,
    nextAction,
    confirmedTerms: result.confirmedTerms,
  };
}

function upsertErrorProfile(state: AppState, userId: string, errorType: ErrorType, example: string) {
  if (errorType === "none") return;
  const existing = state.errorProfiles.find((profile) => profile.userId === userId && profile.errorType === errorType);
  if (existing) {
    existing.frequency += 1;
    existing.recentExamples = [example, ...existing.recentExamples].slice(0, 4);
    return;
  }
  state.errorProfiles.push({
    id: `err-${Date.now()}`,
    userId,
    errorType,
    frequency: 1,
    recentExamples: [example]
  });
}

// FSRS-5

const FSRS_W = [
  0.4072, 1.1829, 3.1262, 15.4722, // w[0-3]: initial S per grade 1-4
  7.2102, 0.5316,                   // w[4-5]: initial difficulty
  1.0651, 0.0589,                   // w[6-7]: difficulty update
  1.5330, 0.1544, 1.0039,           // w[8-10]: recall stability
  1.9417, 0.1100, 0.2900, 2.2700,   // w[11-14]: lapse stability
  0.2500, 0.4100,                   // w[15-16]: mean reversion + hard penalty
];

export function initialStability(g: FSRSGrade): number {
  return FSRS_W[g - 1];
}

export function initialDifficulty(g: FSRSGrade): number {
  return Math.min(10, Math.max(1, FSRS_W[4] - Math.exp(FSRS_W[5] * (g - 1)) + 1));
}

export function retrievability(t: number, S: number): number {
  return Math.pow(0.9, t / S);
}

export function stabilityAfterRecall(S: number, D: number, R: number, g: FSRSGrade): number {
  // w[15] = hard_penalty multiplier, w[16] = easy_bonus multiplier (py-fsrs convention)
  const hardPenalty = g === 2 ? FSRS_W[15] : 1;
  const easyBonus = g === 4 ? FSRS_W[16] : 1;
  const inner = Math.exp(FSRS_W[8]) * (11 - D) * Math.pow(S, -FSRS_W[9]) * (Math.exp(FSRS_W[10] * (1 - R)) - 1);
  return Math.max(S * (inner * hardPenalty * easyBonus + 1), S + 0.1);
}

export function stabilityAfterLapse(S: number, D: number, R: number): number {
  return Math.max(FSRS_W[11] * Math.pow(D, -FSRS_W[12]) * (Math.pow(S + 1, FSRS_W[13]) - 1) * Math.exp(FSRS_W[14] * (1 - R)), 0.1);
}

export function updateDifficulty(D: number, g: FSRSGrade): number {
  const delta = -FSRS_W[6] * (g - 3);
  return Math.min(10, Math.max(1, D + delta + FSRS_W[7] * (FSRS_W[4] - D + delta)));
}

export function nextFSRSInterval(S: number): number {
  return Math.min(365, Math.max(1, Math.round(S)));
}

export function reviewStatusLabel(S: number): ReviewStatus {
  if (S < 5) return "exposed";
  if (S < 21) return "recalled_once";
  if (S < 90) return "stable";
  return "stable";
}

export function autoGrade(communicativeSuccess: boolean, score: number): FSRSGrade {
  if (!communicativeSuccess) return 1;
  if (score >= 0.9) return 3;
  if (score >= 0.7) return 2;
  return 1;
}


// Legacy band functions kept for any remaining internal callers during migration
export function reviewBand(r: Pick<ReviewSchedule, "consecutiveSuccesses">): ReviewBand {
  if (r.consecutiveSuccesses >= 6) return "maintenance";
  if (r.consecutiveSuccesses >= 3) return "consolidation";
  return "acquisition";
}

export const BAND_INTERVALS: Record<ReviewBand, number[]> = {
  acquisition: [1, 2, 4],
  consolidation: [7, 14, 30],
  maintenance: [60, 120, 240],
};

export function nextInterval(r: Pick<ReviewSchedule, "consecutiveSuccesses" | "lapsesCount">, success: boolean): { intervalDays: number; band: ReviewBand; consecutiveSuccesses: number; lapsesCount: number } {
  if (!success) {
    const lapsesCount = r.lapsesCount + 1;
    const consecutiveSuccesses = Math.max(0, r.consecutiveSuccesses - 3);
    const band = reviewBand({ ...r, consecutiveSuccesses });
    return { intervalDays: BAND_INTERVALS[band][0], band, consecutiveSuccesses, lapsesCount };
  }
  const consecutiveSuccesses = r.consecutiveSuccesses + 1;
  const band = reviewBand({ ...r, consecutiveSuccesses });
  const intervals = BAND_INTERVALS[band];
  const posInBand = consecutiveSuccesses % intervals.length;
  return { intervalDays: intervals[posInBand], band, consecutiveSuccesses, lapsesCount: r.lapsesCount };
}

export function updateReviewForItem(state: AppState, itemId: string, grade: FSRSGrade, userId: string) {
  const review = state.reviewSchedules.find((e) => e.itemId === itemId && e.userId === userId);
  const success = grade >= 2;

  if (!review) {
    const S = initialStability(grade);
    const D = initialDifficulty(grade);
    const intervalDays = nextFSRSInterval(S);
    state.reviewSchedules.push({
      id: `review-${itemId}-${Date.now()}`,
      itemId,
      userId,
      status: success ? reviewStatusLabel(S) : "failed",
      intervalDays,
      dueAt: todayIso(intervalDays),
      lastResult: success ? "success" : "failure",
      timesSeen: 1,
      consecutiveSuccesses: success ? 1 : 0,
      lapsesCount: success ? 0 : 1,
      stability: S,
      difficulty: D,
    });
    return;
  }

  // Migration: derive FSRS fields from legacy band state
  if (review.stability === undefined) {
    review.stability = Math.max(1, review.intervalDays);
    review.difficulty = Math.min(10, Math.max(1, 5 + review.lapsesCount * 0.5));
  }

  const S = review.stability;
  const D = review.difficulty!;
  const lastDue = new Date(review.dueAt).getTime() - review.intervalDays * 86400000;
  const daysSince = Math.max(0, (Date.now() - lastDue) / 86400000);
  const R = retrievability(daysSince, S);

  let newS: number;
  if (grade === 1) {
    newS = stabilityAfterLapse(S, D, R);
  } else {
    newS = stabilityAfterRecall(S, D, R, grade);
  }
  const newD = updateDifficulty(D, grade);
  const intervalDays = nextFSRSInterval(newS);

  review.timesSeen += 1;
  review.lastResult = success ? "success" : "failure";
  review.stability = newS;
  review.difficulty = newD;
  review.intervalDays = intervalDays;
  review.dueAt = todayIso(intervalDays);
  review.consecutiveSuccesses = success ? review.consecutiveSuccesses + 1 : Math.max(0, review.consecutiveSuccesses - 3);
  review.lapsesCount = success ? review.lapsesCount : review.lapsesCount + 1;
  review.status = success ? reviewStatusLabel(newS) : "failed";
}

function getUser(state: AppState, userId: string) {
  const user = state.users.find((entry) => entry.id === userId);
  if (!user) throw new Error("User not found.");
  return user;
}

export async function submitPlacement(userId: string, payload: {
  goal: string;
  selfRatedCefr: string;
  duolingoStatus: string;
  lessonLength: string;
  skillFocus: string[];
  answers: Record<string, string>;
}) {
  const state = await getAppStateForUser(userId);
  const user = getUser(state, userId);
  user.goal = payload.goal;
  user.selfRatedCefr = payload.selfRatedCefr;
  user.duolingoStatus = payload.duolingoStatus;
  user.lessonLength = payload.lessonLength;
  user.skillFocus = payload.skillFocus;

  const score = state.placementTasks.reduce((acc, task) => {
    const answer = normalize(payload.answers[task.id] ?? "");
    const matched = task.expectedKeywords.every((keyword) => containsPhrase(answer, normalize(keyword)));
    return acc + (matched ? 1 : 0);
  }, 0);
  user.currentBand = inferBandFromScore(score);
  await upsertUserPreferences(userId, {
    currentBand: user.currentBand,
    goal: user.goal,
    selfRatedCefr: user.selfRatedCefr,
    duolingoStatus: user.duolingoStatus,
    lessonLength: user.lessonLength,
    skillFocus: user.skillFocus,
  });
  return { assignedBand: user.currentBand, score };
}

function lessonReadiness(userBand: CEFRBand, lesson: Lesson, userOverride: boolean) {
  if (lesson.cefrBand !== "B1 Bridge") return true;
  return userBand === "B1 Bridge" || userBand === "A2 Consolidation" || userOverride;
}

/** Whether an attempt counts as right: the same rule for every label, colour and symbol. */
export function attemptPassed(attempt: Pick<Attempt, "communicativeSuccess" | "correctnessScore">): boolean {
  return attempt.communicativeSuccess && attempt.correctnessScore >= 0.8;
}

const byTime = (a: Attempt, b: Attempt) => a.createdAt.localeCompare(b.createdAt);

/** The learner's latest attempt at a step in one session, whatever order attempts were loaded in. */
export function latestAttemptFor(
  attempts: Attempt[],
  key: { userId: string; sessionId: string; exerciseId: string }
): Attempt | undefined {
  return attempts
    .filter((a) => a.userId === key.userId && a.sessionId === key.sessionId && a.exerciseId === key.exerciseId)
    .sort(byTime)
    .at(-1);
}

/** The learner's five newest attempts, newest first. */
export function recentAttemptsFor(attempts: Attempt[], userId: string): Attempt[] {
  return attempts.filter((a) => a.userId === userId).sort(byTime).reverse().slice(0, 5);
}

export function computeDashboard(state: AppState, userId: string): DashboardData {
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw new Error("User not found.");
  const dueSchedules = state.reviewSchedules.filter((item) => new Date(item.dueAt).getTime() <= Date.now());
  const dueReviews = dueSchedules.length;
  // A due schedule's itemId is either a language item or a scenario chunk —
  // resolve both to a human-readable phrase. Never surface the raw id (e.g.
  // "nl.scenario.huisarts.chunk.ik_ben_verkouden"); drop unresolved ones so the
  // banner shows real phrases and folds the rest into the "+N more" count.
  const dueItemTexts = dueSchedules
    .map((r) =>
      state.languageItems.find((i) => i.id === r.itemId)?.text
      ?? state.scenarioChunks.find((c) => c.id === r.itemId)?.text
      ?? null
    )
    .filter((text): text is string => text !== null)
    .slice(0, 3);
  const recentAttempts = recentAttemptsFor(state.attempts, userId);
  const completedLessons = state.lessonSessions.filter((session) => session.state === "completed").length;
  const skillBalance = {
    reading: state.lessons.filter((lesson) => lesson.targetSkills.includes("reading")).length,
    listening: state.lessons.filter((lesson) => lesson.targetSkills.includes("listening")).length,
    speaking: state.lessons.filter((lesson) => lesson.targetSkills.includes("speaking")).length,
    writing: state.lessons.filter((lesson) => lesson.targetSkills.includes("writing")).length
  };
  const activeSession = pickActiveSession(state, userId);
  let activeLesson: DashboardData["activeLesson"] = null;
  if (activeSession) {
    const lesson = state.lessons.find((l) => l.id === activeSession.lessonId);
    if (lesson) {
      // Count only resolvable exercises — the same denominator getSessionView /
      // the player use — so "Step 5 / 7" can't disagree with the real playable
      // step count when an exerciseId is dangling. For a review session this is
      // the composed cross-lesson set (ADR-015), not the anchor lesson's steps.
      const totalSteps = selectSessionExercises(state, activeSession).length;
      activeLesson = {
        title: lesson.title,
        currentStep: Math.min(activeSession.currentStepIndex + 1, Math.max(totalSteps, 1)),
        totalSteps,
      };
    }
  }

  let nextExercise: NextExercise | null = null;
  try {
    nextExercise = chooseNextExercise(state, {
      userId,
      recentFocusSkillIds: [],
      hasUndrilledHighSeverityIssue: false,
      cefrBand: user.currentBand,
    });
  } catch {
    // Non-fatal — dashboard still renders without it
  }

  return {
    user,
    dueReviews,
    dueItemTexts,
    recentAttempts,
    completedLessons,
    skillBalance,
    canDoStatements: state.canDoStatements,
    activeSession,
    activeLesson,
    nextExercise,
  };
}

export async function getDashboard(userId: string) {
  const state = await getAppStateForUser(userId);
  return computeDashboard(state, userId);
}

// ---------------------------------------------------------------------------
// B7 — Learner mastery overlay
// ---------------------------------------------------------------------------

function masteryStatus(mastery: number, evidenceCount: number): MasteryStatus {
  if (mastery >= 0.8 && evidenceCount >= 4) return "mastered";
  if (mastery >= 0.65 && evidenceCount >= 3) return "stable";
  if (mastery >= 0.4 && evidenceCount >= 2) return "developing";
  if (evidenceCount >= 1) return "unstable";
  return "unseen";
}

export type SkillUpdateOutcome = "repaired" | "error_unrepaired" | "correct_first_attempt";

export function updateSkillMastery(
  existing: LearnerSkillProgress | undefined,
  userId: string,
  skillId: string,
  outcome: SkillUpdateOutcome,
  now: string = new Date().toISOString()
): LearnerSkillProgress {
  const base: LearnerSkillProgress = existing ?? {
    id: `lsp-${userId}-${skillId}`,
    userId,
    languageId: DEFAULT_LANGUAGE_ID,
    skillId,
    mastery: 0,
    evidenceCount: 0,
    errorCount: 0,
    lastEvidenceAt: null,
    status: "unseen",
    updatedAt: now,
  };

  const delta = outcome === "repaired" ? 0.15
    : outcome === "error_unrepaired" ? -0.10
    : 0.08; // correct_first_attempt

  const mastery = Math.min(1, Math.max(0, base.mastery + delta));
  const errorCount = outcome === "error_unrepaired" ? base.errorCount + 1 : base.errorCount;
  const evidenceCount = base.evidenceCount + 1;

  return {
    ...base,
    mastery,
    evidenceCount,
    errorCount,
    lastEvidenceAt: now,
    status: masteryStatus(mastery, evidenceCount),
    updatedAt: now,
  };
}

export function updateChunkProgress(
  existing: LearnerChunkProgress | undefined,
  userId: string,
  chunkId: string,
  mode: "recognition" | "production",
  correct: boolean,
  now: string = new Date().toISOString()
): LearnerChunkProgress {
  const base: LearnerChunkProgress = existing ?? {
    id: `lcp-${userId}-${chunkId}`,
    userId,
    scenarioChunkId: chunkId,
    recognition: 0,
    production: 0,
    lastReviewedAt: null,
    dueAt: null,
    updatedAt: now,
  };

  const delta = correct ? 0.2 : -0.1;

  if (mode === "recognition") {
    return {
      ...base,
      recognition: Math.min(1, Math.max(0, base.recognition + delta)),
      lastReviewedAt: now,
      updatedAt: now,
    };
  }
  return {
    ...base,
    production: Math.min(1, Math.max(0, base.production + delta)),
    lastReviewedAt: now,
    updatedAt: now,
  };
}

export function updateScenarioProgress(
  existing: LearnerScenarioProgress | undefined,
  userId: string,
  scenarioId: string,
  completed: boolean,
  now: string = new Date().toISOString()
): LearnerScenarioProgress {
  const base: LearnerScenarioProgress = existing ?? {
    id: `lscen-${userId}-${scenarioId}`,
    userId,
    languageId: DEFAULT_LANGUAGE_ID,
    scenarioId,
    attempts: 0,
    completions: 0,
    mastery: 0,
    lastPractisedAt: null,
    updatedAt: now,
  };

  return {
    ...base,
    attempts: base.attempts + 1,
    completions: completed ? base.completions + 1 : base.completions,
    mastery: completed ? Math.min(1, base.mastery + 0.1) : base.mastery,
    lastPractisedAt: now,
    updatedAt: now,
  };
}

function outcomeToFsrsGrade(outcome: SkillUpdateOutcome): FSRSGrade {
  if (outcome === "correct_first_attempt") return 3;
  if (outcome === "repaired") return 2;
  return 1;
}

export function gradeChunkResponse(userResponse: string, chunkText: string, alternatives: string[] = []): FSRSGrade {
  const targets = [chunkText, ...alternatives];
  // An added or missing negation can reverse the meaning even with a near-exact match.
  const negated = (s: string) => /\b(geen|niet|nooit)\b/.test(normalize(s));
  const candidates = targets.filter(target => negated(target) === negated(userResponse));
  if (!candidates.length) return 1;
  const best = transcriptSimilarity(userResponse, candidates);
  if (best.ratio <= 0.1) return 3;  // Good — essentially correct
  if (best.ratio <= 0.35) return 2; // Hard — partially right
  return 1;                         // Again
}

export type MasteryUpdateResult = {
  skillProgress: LearnerSkillProgress[];
  scenarioProgress: LearnerScenarioProgress[];
  chunkProgress: LearnerChunkProgress[];
};

/**
 * Pure function: given a completed exercise and its outcome, computes the
 * updated mastery state arrays. No I/O — returns new/updated records only.
 */
export function computeMasteryUpdates(
  state: AppState,
  exercise: Exercise,
  outcome: { correct: boolean; retried: boolean },
  userId: string,
  now: string = new Date().toISOString()
): MasteryUpdateResult {
  const skillOutcome: SkillUpdateOutcome =
    outcome.correct && !outcome.retried ? "correct_first_attempt"
    : outcome.correct && outcome.retried ? "repaired"
    : "error_unrepaired";

  const newSkillProgress: LearnerSkillProgress[] = [];
  const newChunkProgress: LearnerChunkProgress[] = [];
  const newScenarioProgress: LearnerScenarioProgress[] = [];

  // Skill mastery — primary + secondary skills
  const skillIds = [
    ...(exercise.skillId ? [exercise.skillId] : []),
    ...(exercise.secondarySkillIds ?? []),
  ];
  for (const skillId of skillIds) {
    const existing = state.learnerSkillProgress.find(
      (p) => p.userId === userId && p.skillId === skillId
    );
    newSkillProgress.push(updateSkillMastery(existing, userId, skillId, skillOutcome, now));
  }

  // Chunk progress — targetItemIds that match a scenario chunk
  const chunkIds = exercise.targetItemIds.filter((id) =>
    state.scenarioChunks.some((c) => c.id === id)
  );
  const scenarioIds = new Set<string>();
  const mode = (exercise.stepType === "production" || exercise.stepType === "transfer")
    ? "production" : "recognition";
  const chunkGrade = outcomeToFsrsGrade(skillOutcome);

  for (const chunkId of chunkIds) {
    const existing = state.learnerChunkProgress.find(
      (p) => p.userId === userId && p.scenarioChunkId === chunkId
    );
    const base = existing ?? {
      id: `lcp-${userId}-${chunkId}`,
      userId,
      scenarioChunkId: chunkId,
      recognition: 0,
      production: 0,
      lastReviewedAt: null,
      dueAt: null,
      updatedAt: now,
    };
    newChunkProgress.push(scheduleChunkReview(base, mode, chunkGrade, now));
    const chunk = state.scenarioChunks.find((c) => c.id === chunkId);
    if (chunk) scenarioIds.add(chunk.scenarioId);
  }

  // Scenario progress — one update per scenario touched
  const lessonCompleted = exercise.stepType === "reflection";
  for (const scenarioId of scenarioIds) {
    const existing = state.learnerScenarioProgress.find(
      (p) => p.userId === userId && p.scenarioId === scenarioId
    );
    newScenarioProgress.push(updateScenarioProgress(existing, userId, scenarioId, lessonCompleted, now));
  }

  return { skillProgress: newSkillProgress, scenarioProgress: newScenarioProgress, chunkProgress: newChunkProgress };
}

// ---------------------------------------------------------------------------
// B8 — Adaptive next-best exercise
// ---------------------------------------------------------------------------

export interface ChooseNextExerciseContext {
  userId: string;
  /** The scenario the learner just completed or is in the middle of. */
  currentScenarioId?: string;
  /** Skill IDs from the most recent diagnostic selectedFocus (B6 output). */
  recentFocusSkillIds: string[];
  /** Whether the most recent attempt had a high-severity undrilled issue. */
  hasUndrilledHighSeverityIssue: boolean;
  /** Current CEFR band of the learner. */
  cefrBand: string;
}

/**
 * Selects the next exercise for the learner after completing a step.
 *
 * Priority order (deterministic, fully tested):
 * 1. SRS review — if any chunk cards are critically overdue (dueAt in the past by > 1 day)
 * 2. Repair drill — if the last attempt had a high-severity undrilled issue
 * 3. Scenario continue — if the current scenario has more steps
 * 4. Transfer task — if the just-practised skill has reached "stable" mastery
 * 5. Free production — fallback
 *
 * Vocab-tier progression (the "gradually harder" logic):
 * When selecting which scenario chunks to surface, only chunks whose vocabTier
 * is unlocked for this learner are eligible. Tier 0-1 are always unlocked.
 * Tier 2 unlocks when average production mastery on Tier 1 chunks for that
 * scenario reaches >= 0.6. Tier 3 unlocks when Tier 2 average reaches >= 0.6.
 */
export function chooseNextExercise(
  state: AppState,
  ctx: ChooseNextExerciseContext,
  now: string = new Date().toISOString()
): NextExercise {
  const nowMs = new Date(now).getTime();
  const oneDayMs = 24 * 60 * 60 * 1000;

  // 1. SRS overdue chunks
  const overdueChunks = state.learnerChunkProgress.filter((lcp) => {
    if (lcp.userId !== ctx.userId) return false;
    if (!lcp.dueAt) return false;
    return nowMs - new Date(lcp.dueAt).getTime() > oneDayMs;
  });
  if (overdueChunks.length > 0) {
    return {
      kind: "srs_review",
      cardIds: overdueChunks.map((c) => c.scenarioChunkId),
      rationale: `${overdueChunks.length} chunk card(s) are overdue for SRS review`,
    };
  }

  // 2. Repair drill — undrilled high-severity issue from last attempt
  if (ctx.hasUndrilledHighSeverityIssue && ctx.recentFocusSkillIds.length > 0) {
    const skillId = ctx.recentFocusSkillIds[0];
    return {
      kind: "repair_drill",
      skillId,
      scenarioId: ctx.currentScenarioId,
      rationale: `High-severity issue on skill "${skillId}" not yet drilled`,
    };
  }

  // 3. Scenario continue — current scenario has more content at the learner's tier
  if (ctx.currentScenarioId) {
    const scenario = state.scenarios.find((s) => s.id === ctx.currentScenarioId);
    if (scenario) {
      const unlockedTier = getUnlockedVocabTier(state, ctx.userId, ctx.currentScenarioId);
      const eligibleChunks = state.scenarioChunks.filter(
        (c) => c.scenarioId === ctx.currentScenarioId && c.vocabTier <= unlockedTier
      );
      const practisedChunkIds = new Set(
        state.learnerChunkProgress
          .filter((lcp) => lcp.userId === ctx.userId && lcp.production >= 0.6)
          .map((lcp) => lcp.scenarioChunkId)
      );
      const remaining = eligibleChunks.filter((c) => !practisedChunkIds.has(c.id));
      if (remaining.length > 0) {
        const variantOrder = pickScenarioVariant(state, ctx.userId, ctx.currentScenarioId);
        const variantLesson = state.lessons.find(
          (l) => l.scenarioId === ctx.currentScenarioId && l.scenarioVariantOrder === variantOrder
        ) ?? state.lessons.find((l) => l.scenarioId === ctx.currentScenarioId);
        return {
          kind: "scenario_continue",
          scenarioId: ctx.currentScenarioId,
          stepId: remaining[0].id,
          lessonId: variantLesson?.id,
          variantOrder: variantLesson?.scenarioVariantOrder,
          rationale: `Scenario has ${remaining.length} unlocked chunk(s) not yet practised at production level${variantLesson?.scenarioVariantOrder ? ` (variant ${variantLesson.scenarioVariantOrder})` : ""}`,
        };
      }
    }
  }

  // 4. Transfer task — if any recently-practised skill has reached "stable"
  for (const skillId of ctx.recentFocusSkillIds) {
    const progress = state.learnerSkillProgress.find(
      (p) => p.userId === ctx.userId && p.skillId === skillId
    );
    if (progress && (progress.status === "stable" || progress.status === "mastered")) {
      // Find a different scenario that also uses this skill
      const transferScenario = state.scenarios.find(
        (s) => s.id !== ctx.currentScenarioId && s.requiredSkills.includes(skillId)
      );
      if (transferScenario) {
        return {
          kind: "transfer_task",
          scenarioId: transferScenario.id,
          skillId,
          rationale: `Skill "${skillId}" reached "${progress.status}" — transfer to scenario "${transferScenario.id}"`,
        };
      }
    }
  }

  // 5. Free production fallback — pick the scenario where the learner is weakest
  const weakestScenario = findWeakestScenario(state, ctx.userId);
  return {
    kind: "free_production",
    scenarioId: weakestScenario ?? ctx.currentScenarioId,
    frame: "Beschrijf in je eigen woorden wat je zou zeggen in deze situatie.",
    rationale: "No urgent review, drill, or continuation — free production in weakest scenario",
  };
}

/**
 * Returns the highest vocab tier currently unlocked for this user in this scenario.
 * Tier 0–1 always unlocked. Tier 2 unlocks when avg Tier-1 production >= 0.6.
 * Tier 3 unlocks when avg Tier-2 production >= 0.6.
 */
export function getUnlockedVocabTier(
  state: AppState,
  userId: string,
  scenarioId: string
): number {
  const chunkProgress = new Map(
    state.learnerChunkProgress
      .filter((lcp) => lcp.userId === userId)
      .map((lcp) => [lcp.scenarioChunkId, lcp])
  );

  function avgProduction(tier: number): number {
    const chunks = state.scenarioChunks.filter(
      (c) => c.scenarioId === scenarioId && c.vocabTier === tier
    );
    if (chunks.length === 0) return 1; // no chunks at this tier → consider unlocked
    const total = chunks.reduce((sum, c) => sum + (chunkProgress.get(c.id)?.production ?? 0), 0);
    return total / chunks.length;
  }

  if (avgProduction(1) < 0.6) return 1;  // Tier 2 not yet unlocked
  if (avgProduction(2) < 0.6) return 2;  // Tier 3 not yet unlocked
  return 3;
}

/**
 * Pick which scenario variant a learner should attempt next.
 *
 * A "scenario family" is a set of scenario_attempt lessons sharing the same
 * scenarioId, ordered by Lesson.scenarioVariantOrder. The learner advances
 * through the ladder when they have both COMPLETED the current variant and
 * MASTERED its chunks (avg production >= 0.6 on chunks where
 * introducedInVariant <= current variant).
 *
 * Returns the scenarioVariantOrder of the variant to attempt next (clamped to
 * the highest authored variant). For scenarios without variants, returns 1
 * (callers should fall back to legacy single-lesson behavior).
 */
export function pickScenarioVariant(
  state: AppState,
  userId: string,
  scenarioId: string
): number {
  const variants = state.lessons
    .filter((l) => l.scenarioId === scenarioId && typeof l.scenarioVariantOrder === "number")
    .sort((a, b) => (a.scenarioVariantOrder ?? 0) - (b.scenarioVariantOrder ?? 0));
  if (variants.length === 0) return 1;
  const maxOrder = variants[variants.length - 1].scenarioVariantOrder ?? 1;

  const completedCount = state.learnerScenarioProgress
    .find((p) => p.userId === userId && p.scenarioId === scenarioId)?.completions ?? 0;

  const chunkProgress = new Map(
    state.learnerChunkProgress
      .filter((lcp) => lcp.userId === userId)
      .map((lcp) => [lcp.scenarioChunkId, lcp])
  );

  function masteredThroughVariant(v: number): boolean {
    const chunks = state.scenarioChunks.filter(
      (c) => c.scenarioId === scenarioId && (c.introducedInVariant ?? 1) <= v
    );
    if (chunks.length === 0) return true;
    const total = chunks.reduce((sum, c) => sum + (chunkProgress.get(c.id)?.production ?? 0), 0);
    return total / chunks.length >= 0.6;
  }

  let current = 1;
  for (const variant of variants) {
    const order = variant.scenarioVariantOrder ?? 1;
    if (completedCount >= order && masteredThroughVariant(order)) {
      current = order + 1;
    } else {
      break;
    }
  }
  return Math.min(current, maxOrder);
}

function findWeakestScenario(state: AppState, userId: string): string | undefined {
  const progressMap = new Map(
    state.learnerScenarioProgress
      .filter((p) => p.userId === userId)
      .map((p) => [p.scenarioId, p])
  );

  // Scenarios never attempted come first; then sort by lowest mastery
  const sorted = [...state.scenarios].sort((a, b) => {
    const pa = progressMap.get(a.id);
    const pb = progressMap.get(b.id);
    const ma = pa?.mastery ?? -1; // -1 so unseen sorts first
    const mb = pb?.mastery ?? -1;
    return ma - mb;
  });

  return sorted[0]?.id;
}

function sortReviews(state: AppState) {
  return [...state.reviewSchedules].sort((a, b) => {
    const aDue = new Date(a.dueAt).getTime();
    const bDue = new Date(b.dueAt).getTime();
    if (aDue !== bDue) return aDue - bDue;
    if (a.status === "failed" && b.status !== "failed") return -1;
    if (b.status === "failed" && a.status !== "failed") return 1;
    return a.timesSeen - b.timesSeen;
  });
}

// ADR-015: item-centric review composition.
export const REVIEW_SESSION_MAX = 7;

const REVIEW_RECALL_BAND: LessonStepType[] = ["retrieval", "controlled_practice"];
const REVIEW_MID_BAND: LessonStepType[] = ["controlled_practice", "production"];
const REVIEW_PRODUCTION_BAND: LessonStepType[] = ["production", "transfer"];

/**
 * Desirable-difficulty ladder (ADR-015): map an item's FSRS state to the
 * retrieval formats best suited to its memory strength. Weak/lapsed items get
 * cued recall; strong items get free production / transfer in a new context.
 * Every returned step type is in SELF_RATING_STEP_TYPES, so a review picked to
 * match a band still produces a valid self-rating grade for FSRS (ADR-005).
 */
export function formatBand(schedule: Pick<ReviewSchedule, "status" | "stability">): LessonStepType[] {
  if (schedule.status === "failed") return REVIEW_RECALL_BAND;
  const stability = schedule.stability ?? 0;
  if (stability < 7) return REVIEW_RECALL_BAND;
  if (stability < 30) return REVIEW_MID_BAND;
  return REVIEW_PRODUCTION_BAND;
}

/**
 * Build the ordered exercise list for an item-centric review session (ADR-015).
 *
 * Rather than replaying the lesson that introduced a due item, retrieve each
 * due item through a *different* authored exercise drawn from the cross-lesson
 * pool of exercises that target it — restricted to SELF_RATING_STEP_TYPES so the
 * grade is a valid FSRS signal (ADR-005). Format escalates by FSRS state
 * (formatBand) and items are interleaved across origin lessons. Pure and
 * deterministic in state: rotation is keyed off the persisted timesSeen, so
 * successive reviews of the same item cycle through its alternatives.
 *
 * Returns an ordered list of exercise ids, capped at REVIEW_SESSION_MAX. Empty
 * when no due item has a self-rating exercise — callers then fall back to the
 * legacy lesson replay so a review is never blocked.
 */
export function composeReviewExercises(state: AppState, userId: string): string[] {
  const now = Date.now();
  const dueReviews = sortReviews(state)
    .filter((r) => r.userId === userId && (r.status === "failed" || new Date(r.dueAt).getTime() <= now))
    .slice(0, REVIEW_SESSION_MAX);
  if (dueReviews.length === 0) return [];

  const publishedLessonIds = new Set(state.lessons.filter((l) => l.published).map((l) => l.id));
  const isReviewable = (e: Exercise) =>
    SELF_RATING_STEP_TYPES.has(e.stepType) && publishedLessonIds.has(e.lessonId);

  type ReviewPick = { exerciseId: string; lessonId: string };
  const picks: ReviewPick[] = [];
  const chosen = new Set<string>();

  for (const review of dueReviews) {
    const pool = state.exercises
      .filter((e) => isReviewable(e) && e.targetItemIds.includes(review.itemId))
      .sort((a, b) => a.id.localeCompare(b.id));
    if (pool.length === 0) continue; // no valid self-rating review for this item

    // If an already-chosen exercise covers this item, it is already credited
    // (grading updates all of its targetItemIds) — skip to avoid duplicates.
    if (pool.some((e) => chosen.has(e.id))) continue;

    // Prefer the format band matching the item's memory strength; fall back to
    // the whole pool when no exercise sits in the preferred band.
    const band = formatBand(review);
    const preferred = pool.filter((e) => band.includes(e.stepType));
    const candidates = preferred.length > 0 ? preferred : pool;

    // Deterministic anti-repeat rotation keyed off timesSeen.
    const start = ((review.timesSeen % candidates.length) + candidates.length) % candidates.length;
    let pick: Exercise | undefined;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[(start + i) % candidates.length];
      if (!chosen.has(cand.id)) { pick = cand; break; }
    }
    if (!pick) continue;
    chosen.add(pick.id);
    picks.push({ exerciseId: pick.id, lessonId: pick.lessonId });
  }

  // Interleave: greedily avoid two consecutive exercises from the same origin
  // lesson while otherwise preserving most-overdue-first order.
  const ordered: string[] = [];
  const remaining = [...picks];
  let lastLesson: string | null = null;
  while (remaining.length > 0) {
    let idx = remaining.findIndex((p) => p.lessonId !== lastLesson);
    if (idx === -1) idx = 0;
    const [next] = remaining.splice(idx, 1);
    ordered.push(next.exerciseId);
    lastLesson = next.lessonId;
  }
  return ordered;
}

/**
 * Resolve the ordered exercises a session should play (ADR-015). A review
 * session plays its composed cross-lesson set (reviewExerciseIds); a normal
 * session plays its lesson's own steps. Ids that no longer resolve (e.g. an
 * exercise deleted after composition) are filtered out defensively, and an
 * empty/stale review composition falls back to the anchor lesson's exercises so
 * a session is never left with no steps. Pure: no I/O.
 */
export function selectSessionExercises(
  state: AppState,
  session: Pick<LessonSession, "lessonId" | "reviewExerciseIds">,
): Exercise[] {
  const byId = (id: string) => state.exercises.find((e) => e.id === id);
  const lesson = state.lessons.find((l) => l.id === session.lessonId);
  const fromLesson = (lesson?.exerciseIds ?? [])
    .map(byId)
    .filter((e): e is Exercise => Boolean(e));
  const fromReview = (session.reviewExerciseIds ?? [])
    .map(byId)
    .filter((e): e is Exercise => Boolean(e));
  return fromReview.length > 0 ? fromReview : fromLesson;
}

/**
 * Pure sequencer: given the current app state, a user ID, and an optional
 * requested lesson ID, returns the lesson to start next and whether it is a
 * review session.  Has no I/O and no side effects.
 */
export function pickNextLesson(
  state: AppState,
  userId: string,
  requestedLessonId: string | null,
): { lessonId: string; isReview: boolean } | null {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return null;

  if (requestedLessonId) {
    const pinned = state.lessons.find((l) => l.id === requestedLessonId);
    if (!pinned) return null;
    return { lessonId: pinned.id, isReview: false };
  }

  const dueReviews = sortReviews(state).filter(
    (r) => r.userId === userId && (r.status === "failed" || new Date(r.dueAt).getTime() <= Date.now())
  );
  const dueItemIds = new Set(dueReviews.map((r) => r.itemId));

  const eligibleLessons = state.lessons.filter((l) => l.published && lessonReadiness(user.currentBand, l, user.overrideB1));
  const done = completedLessonIds(state, userId);

  // First-run-through ordering: serve NEW content in CourseSection.ordering
  // order rather than raw array position (decision 0002 item A). Lessons whose
  // section is unknown sort to the end; Array.prototype.sort is stable, so
  // lessons within the same section — and the no-courseSections case — keep
  // their array order. This is applied to new-content selection ONLY; the
  // review path below is intentionally left ordered by due-item overlap so it
  // never collapses back into verbatim lesson order (ADR-015).
  const sectionOrdering = new Map(state.courseSections.map((s) => [s.id, s.ordering]));
  const bySectionOrdering = (a: Lesson, b: Lesson) =>
    (sectionOrdering.get(a.sectionId) ?? Infinity) - (sectionOrdering.get(b.sectionId) ?? Infinity);

  const uncompletedBandLessons = eligibleLessons
    .filter((l) => l.cefrBand === user.currentBand && !done.has(l.id))
    .sort(bySectionOrdering);
  const uncompletedStretchLessons = eligibleLessons
    .filter((l) => l.stretchPreview && l.cefrBand !== user.currentBand && !done.has(l.id))
    .sort(bySectionOrdering);

  const reviewCandidates = dueItemIds.size > 0
    ? eligibleLessons
        .filter((l) => l.itemIds.some((id) => dueItemIds.has(id)))
        .sort((a, b) =>
          b.itemIds.filter((id) => dueItemIds.has(id)).length -
          a.itemIds.filter((id) => dueItemIds.has(id)).length
        )
    : [];

  const reviewDue = reviewCandidates.length > 0;

  let selectedLesson: Lesson | undefined;
  let isReview = false;

  if (reviewDue) {
    selectedLesson = reviewCandidates[0];
    isReview = true;
  } else if (uncompletedBandLessons.length > 0) {
    selectedLesson = uncompletedBandLessons[0];
  } else if (uncompletedStretchLessons.length > 0 && ["A2 Consolidation", "B1 Bridge"].includes(user.currentBand)) {
    selectedLesson = uncompletedStretchLessons[0];
  } else if (reviewCandidates.length > 0) {
    selectedLesson = reviewCandidates[0];
    isReview = true;
  } else {
    selectedLesson =
      eligibleLessons.filter((l) => l.cefrBand === user.currentBand).sort(bySectionOrdering)[0] ??
      [...eligibleLessons].sort(bySectionOrdering)[0];
  }

  if (!selectedLesson) return null;
  return { lessonId: selectedLesson.id, isReview };
}

export async function startLesson(userId: string, lessonId: string | null = null, opts: { sessionId?: string } = {}) {
  const state = await getAppStateForUser(userId);
  // Same definition of "the active session" the dashboard uses, so resume and
  // "resume where you left off" never disagree. A review session's lessonId is a
  // previously-completed lesson, so this intentionally does NOT gate on
  // completion — gating there made /lessons/current recreate the session on
  // every refresh and the lesson never advanced.
  const active = pickActiveSession(state, userId);
  if (active) {
    if (!lessonId) {
      // Enforce at-most-one active session: complete any other stale active
      // sessions (orphans from earlier abandons) so resume stays deterministic
      // and they don't accumulate.
      for (const stale of state.lessonSessions) {
        if (stale.userId === userId && stale.state === "active" && stale.id !== active.id) {
          stale.state = "completed";
          stale.updatedAt = new Date().toISOString();
          await saveLessonSession(stale, { organisationId: null, cohortId: null });
        }
      }
      return { resumed: true, sessionId: active.id, lessonId: active.lessonId };
    }
    active.state = "completed";
    active.updatedAt = new Date().toISOString();
    await saveLessonSession(active, { organisationId: null, cohortId: null });
  }

  const picked = pickNextLesson(state, userId, lessonId);
  if (!picked) throw new Error("No lesson available to start.");

  if (lessonId) {
    const pinned = state.lessons.find((l) => l.id === picked.lessonId);
    if (!pinned) throw new Error(`Lesson not found: ${lessonId}`);
    const now = new Date().toISOString();
    const session: LessonSession = {
      id: opts.sessionId ?? crypto.randomUUID(),
      userId,
      lessonId: pinned.id,
      currentStepIndex: 0,
      state: "active",
      completedStepIds: [],
      retryCounts: {},
      createdAt: now,
      updatedAt: now,
    };
    await saveLessonSession(session, { organisationId: null, cohortId: null });
    return { resumed: false, sessionId: session.id, lessonId: pinned.id };
  }

  const { lessonId: selectedLessonId, isReview } = picked;
  // ADR-015: compose an item-centric, varied review set. Falls back to the
  // anchor lesson's own exercises (legacy replay) when composition is empty.
  const reviewExerciseIds = isReview ? composeReviewExercises(state, userId) : [];
  const now = new Date().toISOString();
  const session: LessonSession = {
    id: opts.sessionId ?? crypto.randomUUID(),
    userId,
    lessonId: selectedLessonId,
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    isReview,
    reviewExerciseIds: reviewExerciseIds.length > 0 ? reviewExerciseIds : undefined,
    createdAt: now,
    updatedAt: now,
  };
  await saveLessonSession(session, { organisationId: null, cohortId: null });
  return { resumed: false, sessionId: session.id, lessonId: selectedLessonId, isReview };
}

export async function getSessionView(sessionId: string, userId: string) {
  const state = await getAppStateForUser(userId);
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Lesson session not found.");
  const lesson = state.lessons.find((entry) => entry.id === session.lessonId);
  if (!lesson) throw new Error("Lesson not found.");
  const exercises = selectSessionExercises(state, session);
  // Clamp the step index defensively: if lesson content shrank under an
  // in-flight session, an out-of-range index would make the player dereference
  // an undefined exercise and crash. Clamp for display; the player reads
  // currentStepIndex from this session object.
  const safeStepIndex = exercises.length > 0
    ? Math.min(Math.max(session.currentStepIndex, 0), exercises.length - 1)
    : 0;
  const safeSession = safeStepIndex === session.currentStepIndex
    ? session
    : { ...session, currentStepIndex: safeStepIndex };
  const currentExercise = exercises[safeStepIndex];
  const targetItemIds = new Set(exercises.flatMap((e) => e.targetItemIds));
  const languageItems = state.languageItems.filter((item) => targetItemIds.has(item.id));
  return { session: safeSession, lesson, exercises, currentExercise, requiredOrder: CANONICAL_LESSON_STEP_ORDER, languageItems };
}

/**
 * Grade one lesson answer the way the attempt route does: finds the passage for
 * reading questions and the revised step for revision steps, then evaluates.
 * Exported so content sweeps exercise exactly the production path.
 */
const TARGET_GRAMMAR_STEPS: ReadonlySet<LessonStepType> = new Set([
  "retrieval", "focus_on_form", "controlled_practice", "production", "transfer", "feedback",
]);

/**
 * Tell the grader which grammar the lesson practises (via tutorNote), so an
 * error in that form fails the step and the correction names the right rule.
 * Reading and reflection steps are not graded on grammar and are returned as-is.
 */
export function withTargetGrammar(
  exercise: Exercise,
  lesson: Lesson | undefined,
  patterns: GrammarPattern[]
): Exercise {
  if (!lesson || !TARGET_GRAMMAR_STEPS.has(exercise.stepType)) return exercise;
  const targets = lesson.grammarPatternIds
    .map((id) => patterns.find((p) => p.id === id))
    .filter((p): p is GrammarPattern => !!p)
    .map((p) => `${p.pattern}: ${p.explanation}`);
  if (!targets.length) return exercise;
  const note = `Target grammar of this lesson: ${targets.join(" ")}`;
  return { ...exercise, tutorNote: exercise.tutorNote ? `${exercise.tutorNote} ${note}` : note };
}

export async function gradeLessonAnswer(
  state: Pick<AppState, "lessons" | "exercises"> & Partial<Pick<AppState, "grammarPatterns">>,
  exercise: Exercise,
  input: string,
  opts?: { userId?: string }
): Promise<ExerciseEvaluation> {
  const lesson = state.lessons.find((l) => l.id === exercise.lessonId);
  // A revision step is graded against the step it revises (the one before it).
  let revisedExercise: Exercise | undefined;
  if (exercise.stepType === "feedback" && lesson) {
    const index = lesson.exerciseIds.indexOf(exercise.id);
    revisedExercise = index > 0 ? state.exercises.find((e) => e.id === lesson.exerciseIds[index - 1]) : undefined;
  }
  const patterns = state.grammarPatterns ?? [];
  if (revisedExercise) revisedExercise = withTargetGrammar(revisedExercise, lesson, patterns);
  const passage = readingPassageFor(exercise, lesson, state.exercises);
  const withPassage = passage && !exercise.passageText ? { ...exercise, passageText: passage } : exercise;
  const gradedExercise = withTargetGrammar(withPassage, lesson, patterns);
  return evaluateExercise(input, gradedExercise, { ...opts, revisedExercise });
}

export async function submitLessonAttempt(
  sessionId: string,
  payload: { exerciseId: string; inputText: string; inputAudioUrl?: string | null; audioBase64?: string | null; latencyMs?: number },
  opts?: { userId?: string }
) {
  const userId = opts?.userId ?? "";
  const state = await getAppStateForUser(userId);
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Session not found.");
  const exercise = state.exercises.find((entry) => entry.id === payload.exerciseId);
  if (!exercise) throw new Error("Exercise not found.");

  let pronunciationResult: PronunciationResult | null = null;
  let pronunciationError: string | null = null;
  let inputTextForGrading = payload.inputText;

  if (exercise.pronunciationRef && payload.audioBase64) {
    const outcome = await assessPronunciation(
      payload.audioBase64,
      exercise.pronunciationRef,
      exercise.languageId ?? DEFAULT_LANGUAGE_ID,
      opts?.userId ? { userId: opts.userId } : undefined
    );
    if (outcome.ok) {
      pronunciationResult = outcome.result;
      if (outcome.result.transcript) {
        inputTextForGrading = outcome.result.transcript;
      }
    } else {
      pronunciationError = outcome.error;
    }
  }

  const result = await gradeLessonAnswer(state, exercise, inputTextForGrading, opts);

  if (pronunciationResult && exercise.pronunciationRef) {
    const { passes, weakWords } = scorePronunciationAttempt(pronunciationResult);
    if (!passes) {
      const accuracy = pronunciationResult.scores.accuracy;
      result.correctnessScore = Math.min(result.correctnessScore, 0.5);
      result.communicativeSuccess = false;
      result.hint = weakWords.length
        ? `Pronunciation accuracy was ${accuracy}/100 — aim for ${PRONUNCIATION_PASS_THRESHOLD}+. Focus on: ${weakWords.join(", ")}.`
        : `Pronunciation accuracy was ${accuracy}/100. Aim for at least ${PRONUNCIATION_PASS_THRESHOLD}/100 — listen to the model again and re-record.`;
      result.explanation = result.explanation
        ? `${result.explanation} Pronunciation accuracy did not meet the ${PRONUNCIATION_PASS_THRESHOLD}/100 threshold for this exercise.`
        : `Pronunciation accuracy did not meet the ${PRONUNCIATION_PASS_THRESHOLD}/100 threshold for this exercise.`;
    }
  }

  const attempt: Attempt = {
    id: crypto.randomUUID(),
    sessionId,
    exerciseId: exercise.id,
    userId,
    inputText: payload.inputText,
    inputAudioUrl: payload.inputAudioUrl ?? null,
    correctnessScore: result.correctnessScore,
    communicativeSuccess: result.communicativeSuccess,
    targetError: result.targetError,
    retryCount: session.retryCounts[exercise.id] ?? 0,
    latencyMs: payload.latencyMs ?? 0,
    createdAt: new Date().toISOString()
  };

  let diagnosticFocus: DetectedIssue[] = [];
  if (DEFAULT_FEATURES.misconceptionEngine) {
    const lesson = state.lessons.find((l) => l.id === exercise.lessonId);
    const diagnosis = diagnoseAttempt({
      text: inputTextForGrading,
      stepType: exercise.stepType,
      userId,
      cefrBand: lesson?.cefrBand ?? "A2 Consolidation",
      misconceptions: initialState.misconceptions,
      priorAttempts: state.attempts,
      sessionId: attempt.sessionId,
      exerciseId: attempt.exerciseId,
      scenarioRequiredSkills: lesson ? lessonSkillIds(lesson, initialState.grammarPatterns) : [],
      formal: lesson?.grammarPatternIds.includes("gp-u-register") ?? false,
      skillLabels: Object.fromEntries(initialState.skills.map((sk) => [sk.id, sk.label])),
    });
    if (diagnosis.errorTags.length) attempt.errorTags = diagnosis.errorTags;
    diagnosticFocus = diagnosis.focus;
  }

  const feedbackPayload = buildFeedback(exercise, result, inputTextForGrading);
  const feedback: FeedbackEvent = {
    id: `feedback-${Date.now()}`,
    attemptId: attempt.id,
    ...feedbackPayload
  };

  session.retryCounts[exercise.id] = feedback.retryRequested ? (session.retryCounts[exercise.id] ?? 0) + 1 : session.retryCounts[exercise.id] ?? 0;
  session.updatedAt = new Date().toISOString();

  state.attempts.push(attempt);
  state.feedbackEvents.push(feedback);
  upsertErrorProfile(state, userId, result.targetError, payload.inputText);

  if (!feedback.retryRequested && exercise.stepType !== "feedback") {
    session.completedStepIds = Array.from(new Set([...session.completedStepIds, exercise.id]));
  }

  await Promise.all([
    recordStepAttempt(attempt, { lessonAttemptId: sessionId, stepType: exercise.stepType }),
    saveLessonSession(session, { organisationId: null, cohortId: null }),
  ]);
  // The model that graded, for the feedback record (reading questions and
  // reflections use the feedback model, not the grading model).
  return { attempt, feedback, pronunciationResult, pronunciationError, diagnosticFocus, gradingModel: result.model };
}

export function computeAdvance(
  state: AppState,
  sessionId: string,
  userId: string,
  grade?: FSRSGrade
): { state: AppState } & ({ completed: true; bandAdvanced: CEFRBand | null; lessonId: string } | { completed: false; nextExerciseId: string }) {
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Session not found.");
  const lesson = state.lessons.find((entry) => entry.id === session.lessonId);
  if (!lesson) throw new Error("Lesson not found.");

  // ADR-015: advance over the same exercise list the player renders — the
  // composed review set for a review session, the lesson's own steps otherwise.
  const exercises = selectSessionExercises(state, session);

  let nextIndex = session.currentStepIndex + 1;

  const nextExercise = exercises[nextIndex];
  const currentExercise = exercises[session.currentStepIndex];

  // instruct steps have no attempt submission — mark complete on advance so
  // jump-to-step navigation can reach them after they've been seen.
  if (currentExercise?.stepType === "instruct") {
    session.completedStepIds = Array.from(new Set([...session.completedStepIds, currentExercise.id]));
  }

  // Apply SRS update for the exercise being advanced past.
  // User self-rating is only meaningful on recall steps where they are actively
  // retrieving from memory. On reading/comprehension steps the user rates reading
  // ease, not vocabulary recall, so we use autoGrade from attempt correctness instead.
  if (currentExercise && currentExercise.stepType !== "feedback" && currentExercise.stepType !== "instruct" && currentExercise.targetItemIds.length > 0) {
    const lastAttempt = latestAttemptFor(state.attempts, { userId, sessionId, exerciseId: currentExercise.id });
    const selfRated = grade !== undefined && SELF_RATING_STEP_TYPES.has(currentExercise.stepType);
    // No attempt in this session (a skipped step) and no self-rating: no evidence, no review update.
    const effectiveGrade: FSRSGrade | undefined = selfRated
      ? grade
      : lastAttempt
        ? autoGrade(lastAttempt.communicativeSuccess, lastAttempt.correctnessScore)
        : undefined;
    if (effectiveGrade !== undefined) {
      currentExercise.targetItemIds.forEach((itemId) => updateReviewForItem(state, itemId, effectiveGrade, userId));
    }
  }

  if (
    nextExercise?.stepType === "feedback" &&
    currentExercise?.stepType === "production" &&
    session.completedStepIds.includes(currentExercise.id)
  ) {
    nextIndex += 1;
  }
  // reflection is never auto-skipped — learner must advance through it manually

  if (nextIndex >= exercises.length) {
    session.state = "completed";
    session.updatedAt = new Date().toISOString();
    // On completion, update any lesson items not already scheduled via exercise advances
    lesson.itemIds.forEach((itemId) => {
      const existing = state.reviewSchedules.find((r) => r.itemId === itemId && r.userId === userId);
      if (!existing) updateReviewForItem(state, itemId, grade ?? 3, userId);
    });
    const user = getUser(state, userId);
    const done = completedLessonIds(state, user.id);
    done.add(lesson.id);
    updateCanDoMastery(state, lesson, done);
    const nextBand = nextBandIfReady(state, user);
    if (nextBand) {
      user.currentBand = nextBand;
    }
    return { state, completed: true, bandAdvanced: nextBand ?? null, lessonId: lesson.id };
  }

  session.currentStepIndex = nextIndex;
  session.updatedAt = new Date().toISOString();
  return { state, completed: false, nextExerciseId: exercises[nextIndex].id };
}

export async function advanceLesson(sessionId: string, userId: string, grade?: FSRSGrade) {
  const state = await getAppStateForUser(userId);
  const result = computeAdvance(state, sessionId, userId, grade);
  const session = result.state.lessonSessions.find((s) => s.id === sessionId);

  const prefUpdate: Record<string, unknown> = {};
  const updatedReviews = result.state.reviewSchedules.filter((r) => r.userId === userId);
  if (updatedReviews.length > 0) prefUpdate.reviewSchedules = updatedReviews;
  if (result.completed) {
    const user = result.state.users.find((u) => u.id === userId);
    if (user?.currentBand) prefUpdate.currentBand = user.currentBand;
  }

  const writes: Promise<void>[] = [];
  if (session) {
    writes.push(saveLessonSession({ ...session, userId }, { organisationId: null, cohortId: null }));
  }
  if (Object.keys(prefUpdate).length > 0) {
    writes.push(upsertUserPreferences(userId, prefUpdate));
  }
  await Promise.all(writes);

  if (result.completed) {
    return { completed: true as const, bandAdvanced: result.bandAdvanced, lessonId: result.lessonId };
  }
  return { completed: false as const, nextExerciseId: result.nextExerciseId };
}

export async function jumpToStep(sessionId: string, targetIndex: number, userId: string) {
  const state = await getAppStateForUser(userId);
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Session not found.");
  const lesson = state.lessons.find((entry) => entry.id === session.lessonId);
  if (!lesson) throw new Error("Lesson not found.");
  // ADR-015: navigate within the rendered list (composed review set or lesson).
  const exercises = selectSessionExercises(state, session);
  if (targetIndex >= exercises.length) {
    throw new Error("Target step out of range.");
  }
  const completedIndex = exercises.reduce((max, ex, idx) => {
    return session.completedStepIds.includes(ex.id) && idx > max ? idx : max;
  }, -1);
  const maxReached = Math.max(session.currentStepIndex, completedIndex);
  if (targetIndex > maxReached) {
    throw new Error("Jumping to a step that has not been reached yet is not allowed.");
  }
  session.currentStepIndex = targetIndex;
  session.updatedAt = new Date().toISOString();
  await saveLessonSession(session, { organisationId: null, cohortId: null });
  return { currentStepIndex: targetIndex };
}

/**
 * Admin-only: start an arbitrary lesson at an arbitrary step for `userId`,
 * bypassing band/completion gating. Pins the lesson via startLesson (which
 * already ignores sequencing for a requested lessonId and retires any active
 * session), then sets the step directly — deliberately skipping jumpToStep's
 * "step not yet reached" guard, which is the whole point of an admin jump.
 * The step is clamped to the lesson's real playable length. Auth (checkIsAdmin)
 * is enforced by the caller (the settings server action).
 */
export async function adminStartLessonAtStep(
  userId: string,
  lessonId: string,
  stepIndex: number,
): Promise<{ sessionId: string; lessonId: string; stepIndex: number }> {
  const started = await startLesson(userId, lessonId);
  const sessionId = started.sessionId;
  const state = await getAppStateForUser(userId);
  const session = state.lessonSessions.find((s) => s.id === sessionId);
  if (!session) throw new Error("Session not found after start.");
  const stepCount = selectSessionExercises(state, session).length;
  const clamped = Math.max(0, Math.min(Math.trunc(stepIndex) || 0, Math.max(stepCount - 1, 0)));
  if (clamped !== session.currentStepIndex) {
    session.currentStepIndex = clamped;
    session.updatedAt = new Date().toISOString();
    await saveLessonSession(session, { organisationId: null, cohortId: null });
  }
  return { sessionId, lessonId: session.lessonId, stepIndex: clamped };
}

export async function getReviewsQueue(userId: string) {
  const state = await getAppStateForUser(userId);
  const sorted = sortReviews(state);
  return sorted.map((review) => ({
    ...review,
    item: state.languageItems.find((item) => item.id === review.itemId)
  }));
}

export async function submitReviewAttempt(itemId: string, inputText: string, userId: string, grade?: FSRSGrade) {
  const state = await getAppStateForUser(userId);
  const item = state.languageItems.find((entry) => entry.id === itemId);
  if (!item) throw new Error("Item not found.");
  const match = containsPhrase(normalize(inputText), normalize(item.text)) || containsPhrase(normalize(inputText), normalize(item.translation));
  const effectiveGrade: FSRSGrade = grade ?? autoGrade(match, match ? 1.0 : 0.0);
  updateReviewForItem(state, itemId, effectiveGrade, userId);
  await upsertUserPreferences(userId, {
    reviewSchedules: state.reviewSchedules.filter((r) => r.userId === userId),
  });
  return {
    success: match,
    nextAction: match ? "advance" : "retry",
    hint: match ? "Good. This item will appear less often now." : `Reuse '${item.text}' in a full sentence before moving on.`
  };
}

export async function getProgressMap(userId: string) {
  const state = await getAppStateForUser(userId);
  const user = getUser(state, userId);
  const completedLessonIdSet = completedLessonIds(state, user.id);
  return state.courseSections.map((section) => {
    const sectionLessons = state.lessons.filter((lesson) => lesson.sectionId === section.id);
    const completedCount = sectionLessons.filter((l) => completedLessonIdSet.has(l.id)).length;
    const canDos = state.canDoStatements.filter((statement) => statement.linkedSectionIds.includes(section.id));
    const lessons = sectionLessons.map((l) => ({
      id: l.id,
      title: l.title,
      targetSkills: l.targetSkills,
      completed: completedLessonIdSet.has(l.id),
    }));
    return {
      ...section,
      totalLessons: sectionLessons.length,
      completedLessons: completedCount,
      locked: section.cefrBand === "B1 Bridge" && !["A2 Consolidation", "B1 Bridge"].includes(user.currentBand) && !user.overrideB1,
      canDos,
      lessons,
    };
  });
}

export async function getItemDetail(itemId: string, userId: string) {
  const state = await getAppStateForUser(userId);
  const item = state.languageItems.find((entry) => entry.id === itemId);
  if (!item) throw new Error("Item not found.");
  const reviewHistory = state.reviewSchedules.filter((entry) => entry.itemId === itemId);
  const learnerErrors = state.errorProfiles.filter((profile) =>
    profile.recentExamples.some((example) => normalize(example).includes(normalize(item.lemma)))
  );
  return {
    item,
    reviewHistory,
    learnerErrors,
    attempts: state.attempts.filter((attempt) => attempt.itemId === itemId || state.exercises.find((exercise) => exercise.id === attempt.exerciseId)?.targetItemIds.includes(itemId))
  };
}

// ---------------------------------------------------------------------------
// B11 — Chunk SRS scheduling
// ---------------------------------------------------------------------------

/**
 * Computes the next due date for a scenario chunk after a review attempt.
 * Uses the existing FSRS interval logic.
 * mode: "recognition" | "production" — each is a separate card with separate scheduling.
 */
export function scheduleChunkReview(
  existing: LearnerChunkProgress,
  mode: "recognition" | "production",
  grade: FSRSGrade,
  now: string = new Date().toISOString(),
): LearnerChunkProgress {
  const currentMastery = mode === "recognition" ? existing.recognition : existing.production;

  const stability = Math.max(0.5, currentMastery * 10);
  const intervalDays = nextFSRSInterval(stability);
  const dueAt = new Date(new Date(now).getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString();

  const correct = grade >= 3;
  const delta = correct ? 0.2 : -0.1;

  if (mode === "recognition") {
    return {
      ...existing,
      recognition: Math.min(1, Math.max(0, existing.recognition + delta)),
      dueAt,
      lastReviewedAt: now,
      updatedAt: now,
    };
  }
  return {
    ...existing,
    production: Math.min(1, Math.max(0, existing.production + delta)),
    dueAt,
    lastReviewedAt: now,
    updatedAt: now,
  };
}
