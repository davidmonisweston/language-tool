import { DEMO_USER_ID } from "@/lib/data";
import { evaluateRubricWithAnthropic, RubricEvaluation } from "@/lib/anthropic";
import { readState, writeState } from "@/lib/store";
import { AppState, Attempt, CEFRBand, ErrorType, Exercise, FeedbackEvent, Lesson, LessonSession, NextAction, ReviewBand, ReviewSchedule, ReviewStatus } from "@/lib/types";

const requiredLessonOrder = [
  "retrieval", "input", "comprehension_task", "noticing",
  "focus_on_form", "controlled_practice", "production",
  "feedback", "transfer", "reflection"
] as const;

function normalize(text: string) {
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

function transcriptSimilarity(input: string, targets: string[]) {
  const normalizedInput = normalize(input);
  const comparisons = targets.map((target) => {
    const normalizedTarget = normalize(target);
    if (normalizedInput.includes(normalizedTarget)) {
      return { target, normalizedTarget, distance: 0, ratio: 0 };
    }
    const distance = levenshtein(normalizedInput, normalizedTarget);
    const maxLength = Math.max(normalizedInput.length, normalizedTarget.length, 1);
    return { target, normalizedTarget, distance, ratio: distance / maxLength };
  });
  return comparisons.sort((left, right) => left.ratio - right.ratio)[0];
}

function firstMismatchSegment(input: string, target: string) {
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

const REQUIRED_TERM_GROUPS: Record<string, { label: string; alternatives: string[] }[]> = {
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
    { label: "moet", alternatives: ["moet"] },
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
  "lesson-b1-culture-focus_on_form": [
    { label: "zijn", alternatives: ["zijn"] },
    { label: "gebouwd", alternatives: ["gebouwd"] }
  ],
  "lesson-b1-culture-controlled_practice": [
    { label: "is", alternatives: ["is"] },
    { label: "opgericht", alternatives: ["opgericht"] }
  ],
  "lesson-b1-integration-noticing": [
    { label: "probleem", alternatives: ["probleem"] },
    { label: "mening", alternatives: ["mening"] },
    { label: "actie", alternatives: ["actie"] }
  ]
};

function evaluateRequiredTerms(input: string, exercise: Exercise): ExerciseEvaluation | null {
  const groups = REQUIRED_TERM_GROUPS[exercise.id];
  if (!groups) return null;

  const value = normalize(input);
  const missing = groups.filter((group) =>
    !group.alternatives.some((alternative) => value.includes(normalize(alternative)))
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

  const presentCount = groups.length - missing.length;
  return {
    correctnessScore: presentCount > 0 ? 0.55 : 0.2,
    communicativeSuccess: presentCount > 0,
    targetError: presentCount > 0 ? "vocabulary" : errorTypeForAttempt(input, exercise),
    gradingSource: "deterministic",
    hint: `Add: ${missing.map((group) => group.label).join(", ")}.`,
    explanation: `This task asks for multiple specific parts. Your answer is missing: ${missing.map((group) => group.label).join(", ")}.`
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

function evaluateExerciseDeterministically(input: string, exercise: Exercise): ExerciseEvaluation {
  const value = normalize(input);
  const exact = exercise.expectedOutputs.some((output) => normalize(output) === value);
  const variant = exercise.allowedVariants.some((output) => value.includes(normalize(output)));

  if (exercise.id === "lesson-a1-family-controlled_practice") {
    const usesPossessive = ["mijn", "zijn", "haar"].some((word) => value.includes(word));
    if (!usesPossessive && (value.includes("broer") || value.includes("zus") || value.includes("moeder") || value.includes("vader"))) {
      return {
        correctnessScore: 0.55,
        communicativeSuccess: true,
        targetError: "vocabulary",
        gradingSource: "deterministic",
        hint: "Use haar broer, not de broer van Jana.",
        explanation: "Your sentence is understandable, but this exercise is practising possessive words. For Jana, write 'Haar broer woont in Praag' rather than 'De broer van Jana woont in Prague'.",
        correctionNote: "Dutch city name: Prague is Praag."
      };
    }
  }

  const requiredTermsResult = evaluateRequiredTerms(input, exercise);
  if (requiredTermsResult) {
    return requiredTermsResult;
  }

  if (exercise.id === "lesson-bridge-connectors-controlled_practice") {
    const correct = value.includes("ik neem de bus omdat het regent") || value.includes("omdat het regent");
    return {
      correctnessScore: correct ? 1 : value.includes("omdat") ? 0.55 : 0.2,
      communicativeSuccess: correct,
      targetError: correct ? "none" : "word_order",
      gradingSource: "deterministic",
      hint: correct ? undefined : "Use: Ik neem de bus omdat het regent.",
      explanation: correct
        ? "Correct: after omdat, the clause is 'het regent'."
        : "The target is the because-clause word order: 'Ik neem de bus omdat het regent.'"
    };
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
    return {
      correctnessScore: value.length >= 8 ? 1 : 0.4,
      communicativeSuccess: value.length >= 8,
      targetError: value.length >= 8 ? "none" : ("meaning" as ErrorType),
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

async function evaluateExercise(input: string, exercise: Exercise): Promise<ExerciseEvaluation> {
  if (exercise.scoringMode === "rubric" && exercise.stepType !== "feedback") {
    try {
      const rubricResult = await evaluateRubricWithAnthropic(exercise, input);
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

function buildAnnotatedAnswer(_exercise: Exercise, result: ExerciseEvaluation, learnerInput: string, correctionNote?: string): FeedbackEvent["annotatedAnswer"] | undefined {
  const original = learnerInput.trim();
  if (!original || !correctionNote || result.targetError === "none") {
    return undefined;
  }

  const quotedMismatch = correctionNote.match(/(?:wrote|You wrote) '([^']+)'.*'(?:correct form is |standard form is )?([^']+)'/i);
  const issueText = quotedMismatch?.[1];
  const suggestion = quotedMismatch?.[2];
  const words = original.split(/(\s+)/);

  if (!issueText) {
    return undefined;
  }

  let marked = false;
  const spans = words.map((word) => {
    if (!marked && normalize(word) === normalize(issueText)) {
      marked = true;
      return {
        text: word,
        status: "issue" as const,
        message: correctionNote,
        suggestion
      };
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

function buildFeedback(exercise: Exercise, resultInput: ExerciseEvaluation, learnerInput: string): Omit<FeedbackEvent, "id" | "attemptId"> {
  const result = normalizeAnthropicFeedback(resultInput);
  // Feedback priority (plan Â§8.2):
  // 1. meaning-blocking â†’ clarification prompt
  // 2. lesson-target form error â†’ metalinguistic prompt
  // 3. recurring profile error â†’ recast
  // 4. other â†’ brief explanation
  const retryRequested = result.targetError === "meaning"
    ? true
    : !result.communicativeSuccess || result.correctnessScore < 0.8;
  const nextAction: NextAction = result.targetError === "meaning"
    ? "mini_lesson"
    : retryRequested
      ? result.targetError === "vocabulary"
        ? "mini_lesson"
        : "retry"
      : "advance";

  const fallbackHint = result.targetError === "meaning"
    ? "Try again - aim to complete the full communicative task."
    : result.hint ?? exercise.hint ?? "Try again and focus on the target form from the prompt.";
  const explanationMap: Record<ErrorType, string> = {
    verb_form: "Check the verb form or auxiliary. This lesson is targeting accurate tense building.",
    word_order: "Move the verb earlier in the clause after the opening phrase.",
    article: "Recheck the noun phrase and article choice.",
    spelling: exercise.interactionMode === "listen_type"
      ? "You heard it correctly overall, but there is a small spelling mistake in the transcription."
      : "The meaning is close, but the written form needs a small correction.",
    register: "The message works, but the tone is less natural for the context.",
    vocabulary: "You need a more precise target word from the lesson.",
    meaning: "The message isn't clear enough to act on. Can you say the same thing in a different way, or add more detail?",
    none: result.explanation ?? exercise.explanation ?? "You completed the task clearly. Carry the same pattern into the transfer step."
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

  return {
    gradingSource: result.gradingSource,
    hint: retryRequested
      ? result.targetError === "spelling" && exercise.interactionMode === "listen_type"
        ? "Almost right. Listen again and correct the spelling."
        : fallbackHint
      : "Correct.",
    retryRequested,
    modelAnswer: exercise.expectedOutputs[0] ?? "Model answer unavailable.",
    explanation,
    correctionNote,
    annotatedAnswer: buildAnnotatedAnswer(exercise, { ...result, explanation }, learnerInput, correctionNote),
    nextAction
  };
}
function buildFeedbackLegacyUnused(exercise: Exercise, result: ExerciseEvaluation, learnerInput: string): Omit<FeedbackEvent, "id" | "attemptId"> {
  // Feedback priority (plan §8.2):
  // 1. meaning-blocking → clarification prompt
  // 2. lesson-target form error → metalinguistic prompt
  // 3. recurring profile error → recast
  // 4. other → brief explanation
  const retryRequested = result.targetError === "meaning"
    ? true
    : !result.communicativeSuccess || result.correctnessScore < 0.8;
  const nextAction: NextAction = result.targetError === "meaning"
    ? "mini_lesson"
    : retryRequested
      ? result.targetError === "vocabulary"
        ? "mini_lesson"
        : "retry"
      : "advance";

  const fallbackHint = result.targetError === "meaning"
    ? "Try again - aim to complete the full communicative task."
    : result.hint ?? exercise.hint ?? "Try again and focus on the target form from the prompt.";
  const explanationMap: Record<ErrorType, string> = {
    verb_form: "Check the verb form or auxiliary. This lesson is targeting accurate tense building.",
    word_order: "Move the verb earlier in the clause after the opening phrase.",
    article: "Recheck the noun phrase and article choice.",
    spelling: exercise.interactionMode === "listen_type"
      ? "You heard it correctly overall, but there is a small spelling mistake in the transcription."
      : "The meaning is close, but the written form needs a small correction.",
    register: "The message works, but the tone is less natural for the context.",
    vocabulary: "You need a more precise target word from the lesson.",
    meaning: "The message isn't clear enough to act on. Can you say the same thing in a different way, or add more detail?",
    none: result.explanation ?? exercise.explanation ?? "You completed the task clearly. Carry the same pattern into the transfer step."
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

  return {
    gradingSource: result.gradingSource,
    hint: retryRequested
      ? result.targetError === "spelling" && exercise.interactionMode === "listen_type"
        ? "Almost right. Listen again and correct the spelling."
        : fallbackHint
      : "Good. Keep the same pattern in the next task.",
    retryRequested,
    modelAnswer: exercise.expectedOutputs[0] ?? "Model answer unavailable.",
    explanation,
    correctionNote,
    annotatedAnswer: buildAnnotatedAnswer(exercise, { ...result, explanation }, learnerInput, correctionNote),
    nextAction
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

function reviewBand(r: ReviewSchedule): ReviewBand {
  if (r.consecutiveSuccesses >= 6) return "maintenance";
  if (r.consecutiveSuccesses >= 3) return "consolidation";
  return "acquisition";
}

const BAND_INTERVALS: Record<ReviewBand, number[]> = {
  acquisition: [1, 2, 4],
  consolidation: [7, 14, 30],
  maintenance: [60, 120, 240],
};

function nextInterval(r: ReviewSchedule, success: boolean): { intervalDays: number; band: ReviewBand; consecutiveSuccesses: number; lapsesCount: number } {
  if (!success) {
    // Lapse: demote one band, reset to band start
    const lapsesCount = r.lapsesCount + 1;
    const consecutiveSuccesses = Math.max(0, r.consecutiveSuccesses - 3);
    const band = reviewBand({ ...r, consecutiveSuccesses });
    return { intervalDays: BAND_INTERVALS[band][0], band, consecutiveSuccesses, lapsesCount };
  }
  const consecutiveSuccesses = r.consecutiveSuccesses + 1;
  const band = reviewBand({ ...r, consecutiveSuccesses });
  const intervals = BAND_INTERVALS[band];
  // Pick interval based on position within band
  const posInBand = consecutiveSuccesses % intervals.length;
  return { intervalDays: intervals[posInBand], band, consecutiveSuccesses, lapsesCount: r.lapsesCount };
}

function updateReviewForItem(state: AppState, itemId: string, success: boolean) {
  const review = state.reviewSchedules.find((e) => e.itemId === itemId && e.userId === DEMO_USER_ID);
  if (!review) {
    state.reviewSchedules.push({
      id: `review-${itemId}-${Date.now()}`,
      itemId,
      userId: DEMO_USER_ID,
      status: success ? "exposed" : "failed",
      intervalDays: success ? 2 : 1,
      dueAt: todayIso(success ? 2 : 1),
      lastResult: success ? "success" : "failure",
      timesSeen: 1,
      consecutiveSuccesses: success ? 1 : 0,
      lapsesCount: success ? 0 : 1,
    });
    return;
  }
  review.timesSeen += 1;
  review.lastResult = success ? "success" : "failure";
  const next = nextInterval(review, success);
  review.intervalDays = next.intervalDays;
  review.dueAt = todayIso(next.intervalDays);
  review.consecutiveSuccesses = next.consecutiveSuccesses;
  review.lapsesCount = next.lapsesCount;
  review.status = success ? (next.band === "maintenance" ? "stable" : next.band === "consolidation" ? "recalled_once" : "exposed") : "failed";
}

function getUser(state: AppState) {
  const user = state.users.find((entry) => entry.id === DEMO_USER_ID);
  if (!user) throw new Error("Demo user not found.");
  return user;
}

export async function submitPlacement(payload: {
  goal: string;
  selfRatedCefr: string;
  duolingoStatus: string;
  lessonLength: string;
  skillFocus: string[];
  answers: Record<string, string>;
}) {
  const state = await readState();
  const user = getUser(state);
  user.goal = payload.goal;
  user.selfRatedCefr = payload.selfRatedCefr;
  user.duolingoStatus = payload.duolingoStatus;
  user.lessonLength = payload.lessonLength;
  user.skillFocus = payload.skillFocus;

  const score = state.placementTasks.reduce((acc, task) => {
    const answer = normalize(payload.answers[task.id] ?? "");
    const matched = task.expectedKeywords.every((keyword) => answer.includes(normalize(keyword)));
    return acc + (matched ? 1 : 0);
  }, 0);
  user.currentBand = inferBandFromScore(score);
  await writeState(state);
  return { assignedBand: user.currentBand, score };
}

function lessonReadiness(userBand: CEFRBand, lesson: Lesson, userOverride: boolean) {
  if (lesson.cefrBand !== "B1 Bridge") return true;
  return userBand === "B1 Bridge" || userBand === "A2 Consolidation" || userOverride;
}

export async function getDashboard() {
  const state = await readState();
  const user = getUser(state);
  const done = completedLessonIds(state, user.id);
  const dueReviews = state.reviewSchedules.filter((item) => new Date(item.dueAt).getTime() <= Date.now()).length;
  const recentAttempts = state.attempts.slice(-5);
  const completedLessons = state.lessonSessions.filter((session) => session.state === "completed").length;
  const skillBalance = {
    reading: state.lessons.filter((lesson) => lesson.targetSkills.includes("reading")).length,
    listening: state.lessons.filter((lesson) => lesson.targetSkills.includes("listening")).length,
    speaking: state.lessons.filter((lesson) => lesson.targetSkills.includes("speaking")).length,
    writing: state.lessons.filter((lesson) => lesson.targetSkills.includes("writing")).length
  };
  return {
    user,
    dueReviews,
    recentAttempts,
    completedLessons,
    skillBalance,
    canDoStatements: state.canDoStatements,
    activeSession: state.lessonSessions.find((session) => session.userId === DEMO_USER_ID && session.state === "active" && !done.has(session.lessonId)) ?? null
  };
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

export async function startLesson() {
  const state = await readState();
  const user = getUser(state);
  const active = state.lessonSessions.find((session) => session.userId === DEMO_USER_ID && session.state === "active");
  if (active) {
    const done = completedLessonIds(state, user.id);
    if (!done.has(active.lessonId)) {
      return { resumed: true, sessionId: active.id, lessonId: active.lessonId };
    }
    active.state = "completed";
    active.updatedAt = new Date().toISOString();
  }

  const reviews = sortReviews(state);
  const dueReviews = reviews.filter((review) => review.status === "failed" || new Date(review.dueAt).getTime() <= Date.now());
  const eligibleLessons = state.lessons.filter((lesson) => lesson.published && lessonReadiness(user.currentBand, lesson, user.overrideB1));
  const currentBandLessons = eligibleLessons.filter((lesson) => lesson.cefrBand === user.currentBand);
  const stretchLessons = eligibleLessons.filter((lesson) => lesson.stretchPreview && lesson.cefrBand !== user.currentBand);
  const dueItemIds = new Set(dueReviews.map((review) => review.itemId));
  const reviewLessons = eligibleLessons.filter((lesson) => lesson.itemIds.some((itemId) => dueItemIds.has(itemId)));
  const done = completedLessonIds(state, user.id);
  const uncompletedCurrentBandLessons = currentBandLessons.filter((lesson) => !done.has(lesson.id));
  const uncompletedReviewLessons = reviewLessons.filter((lesson) => !done.has(lesson.id));
  const uncompletedStretchLessons = stretchLessons.filter((lesson) => !done.has(lesson.id));
  const completedSessions = state.lessonSessions.filter((entry) => entry.userId === DEMO_USER_ID && entry.state === "completed").length;
  const lessonSlot = completedSessions % 10;

  let selectedLesson: Lesson | undefined;
  if (lessonSlot < 5 && uncompletedReviewLessons.length) {
    selectedLesson = uncompletedReviewLessons[0];
  } else if (lessonSlot < 8 && uncompletedCurrentBandLessons.length) {
    selectedLesson = uncompletedCurrentBandLessons[0];
  } else if (uncompletedStretchLessons.length && ["A2 Consolidation", "B1 Bridge"].includes(user.currentBand)) {
    selectedLesson = uncompletedStretchLessons[0];
  } else {
    selectedLesson =
      uncompletedCurrentBandLessons[0] ??
      uncompletedReviewLessons[0] ??
      uncompletedStretchLessons[0] ??
      currentBandLessons[0] ??
      reviewLessons[0] ??
      eligibleLessons[0];
  }

  const session: LessonSession = {
    id: `session-${Date.now()}`,
    userId: DEMO_USER_ID,
    lessonId: selectedLesson.id,
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  state.lessonSessions.push(session);
  await writeState(state);
  return { resumed: false, sessionId: session.id, lessonId: selectedLesson.id };
}

export async function getSessionView(sessionId: string) {
  const state = await readState();
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Lesson session not found.");
  const lesson = state.lessons.find((entry) => entry.id === session.lessonId);
  if (!lesson) throw new Error("Lesson not found.");
  const exercises = lesson.exerciseIds
    .map((exerciseId) => state.exercises.find((entry) => entry.id === exerciseId))
    .filter((entry): entry is Exercise => Boolean(entry));
  const currentExercise = exercises[session.currentStepIndex];
  return { session, lesson, exercises, currentExercise, requiredOrder: requiredLessonOrder };
}

export async function submitLessonAttempt(sessionId: string, payload: { exerciseId: string; inputText: string; inputAudioUrl?: string | null; latencyMs?: number }) {
  const state = await readState();
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Session not found.");
  const exercise = state.exercises.find((entry) => entry.id === payload.exerciseId);
  if (!exercise) throw new Error("Exercise not found.");

  const result = await evaluateExercise(payload.inputText, exercise);
  const attempt: Attempt = {
    id: `attempt-${Date.now()}`,
    sessionId,
    exerciseId: exercise.id,
    userId: DEMO_USER_ID,
    inputText: payload.inputText,
    inputAudioUrl: payload.inputAudioUrl ?? null,
    correctnessScore: result.correctnessScore,
    communicativeSuccess: result.communicativeSuccess,
    targetError: result.targetError,
    retryCount: session.retryCounts[exercise.id] ?? 0,
    latencyMs: payload.latencyMs ?? 0,
    createdAt: new Date().toISOString()
  };

  const feedbackPayload = buildFeedback(exercise, result, payload.inputText);
  const feedback: FeedbackEvent = {
    id: `feedback-${Date.now()}`,
    attemptId: attempt.id,
    ...feedbackPayload
  };

  session.retryCounts[exercise.id] = feedback.retryRequested ? (session.retryCounts[exercise.id] ?? 0) + 1 : session.retryCounts[exercise.id] ?? 0;
  session.updatedAt = new Date().toISOString();

  state.attempts.push(attempt);
  state.feedbackEvents.push(feedback);
  upsertErrorProfile(state, DEMO_USER_ID, result.targetError, payload.inputText);

  if (!feedback.retryRequested && exercise.stepType !== "feedback") {
    session.completedStepIds = Array.from(new Set([...session.completedStepIds, exercise.id]));
    exercise.targetItemIds.forEach((itemId) => updateReviewForItem(state, itemId, true));
  } else if (feedback.retryRequested && exercise.stepType !== "feedback") {
    exercise.targetItemIds.forEach((itemId) => updateReviewForItem(state, itemId, false));
  }

  await writeState(state);
  return { attempt, feedback };
}

export async function advanceLesson(sessionId: string) {
  const state = await readState();
  const session = state.lessonSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new Error("Session not found.");
  const lesson = state.lessons.find((entry) => entry.id === session.lessonId);
  if (!lesson) throw new Error("Lesson not found.");

  const exercises = lesson.exerciseIds
    .map((id) => state.exercises.find((e) => e.id === id))
    .filter((e): e is Exercise => Boolean(e));

  let nextIndex = session.currentStepIndex + 1;

  const nextExercise = exercises[nextIndex];
  const currentExercise = exercises[session.currentStepIndex];
  if (
    nextExercise?.stepType === "feedback" &&
    currentExercise?.stepType === "production" &&
    session.completedStepIds.includes(currentExercise.id)
  ) {
    nextIndex += 1;
  }
  // reflection is never auto-skipped — learner must advance through it manually

  if (nextIndex >= lesson.exerciseIds.length) {
    session.state = "completed";
    session.updatedAt = new Date().toISOString();
    lesson.itemIds.forEach((itemId) => updateReviewForItem(state, itemId, true));
    const user = getUser(state);
    const done = completedLessonIds(state, user.id);
    done.add(lesson.id);
    updateCanDoMastery(state, lesson, done);
    const nextBand = nextBandIfReady(state, user);
    if (nextBand) {
      user.currentBand = nextBand;
    }
    await writeState(state);
    return { completed: true, bandAdvanced: nextBand ?? null };
  }

  session.currentStepIndex = nextIndex;
  session.updatedAt = new Date().toISOString();
  await writeState(state);
  return { completed: false, nextExerciseId: lesson.exerciseIds[nextIndex] };
}

export async function getReviewsQueue() {
  const state = await readState();
  const sorted = sortReviews(state);
  return sorted.map((review) => ({
    ...review,
    item: state.languageItems.find((item) => item.id === review.itemId)
  }));
}

export async function submitReviewAttempt(itemId: string, inputText: string) {
  const state = await readState();
  const item = state.languageItems.find((entry) => entry.id === itemId);
  if (!item) throw new Error("Item not found.");
  const match = normalize(inputText).includes(normalize(item.text)) || normalize(inputText).includes(normalize(item.translation));
  updateReviewForItem(state, itemId, match);
  await writeState(state);
  return {
    success: match,
    nextAction: match ? "advance" : "retry",
    hint: match ? "Stable. This can wait longer now." : `Reuse '${item.text}' in a full sentence before moving on.`
  };
}

export async function getProgressMap() {
  const state = await readState();
  const user = getUser(state);
  return state.courseSections.map((section) => {
    const sectionLessons = state.lessons.filter((lesson) => lesson.sectionId === section.id);
    const completedCount = state.lessonSessions.filter((session) => session.state === "completed" && sectionLessons.some((lesson) => lesson.id === session.lessonId)).length;
    const canDos = state.canDoStatements.filter((statement) => statement.linkedSectionIds.includes(section.id));
    return {
      ...section,
      totalLessons: sectionLessons.length,
      completedLessons: completedCount,
      locked: section.cefrBand === "B1 Bridge" && !["A2 Consolidation", "B1 Bridge"].includes(user.currentBand) && !user.overrideB1,
      canDos
    };
  });
}

export async function getItemDetail(itemId: string) {
  const state = await readState();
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
