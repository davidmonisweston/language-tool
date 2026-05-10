import { promises as fs } from "fs";
import path from "path";
import { initialState } from "@/lib/data";
import { AppState } from "@/lib/types";

const stateDir = path.join(process.cwd(), "data");
const statePath = path.join(stateDir, "app-state.json");

async function ensureStateFile() {
  await fs.mkdir(stateDir, { recursive: true });
  try {
    await fs.access(statePath);
  } catch {
    await fs.writeFile(statePath, JSON.stringify(initialState, null, 2), "utf8");
  }
}

export async function readState(): Promise<AppState> {
  await ensureStateFile();
  const raw = await fs.readFile(statePath, "utf8");
  const parsed = JSON.parse(raw) as AppState;
  return migrateState(parsed);
}

export async function writeState(state: AppState) {
  await ensureStateFile();
  await fs.writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
}

function migrateState(state: AppState): AppState {
  const exerciseDefaults = new Map(
    initialState.exercises.map((exercise) => [exercise.id, exercise])
  );
  const lessonDefaults = new Map(
    initialState.lessons.map((lesson) => [lesson.id, lesson])
  );

  const patchedLessons = state.lessons.map((lesson) => {
    const fallback = lessonDefaults.get(lesson.id);
    return fallback
      ? {
          ...fallback,
          ...lesson,
          targetSkills: fallback.targetSkills ?? lesson.targetSkills,
          prerequisiteTags: fallback.prerequisiteTags ?? lesson.prerequisiteTags,
          unitIntro: fallback.unitIntro ?? lesson.unitIntro,
          itemIds: lesson.itemIds ?? fallback.itemIds,
          grammarPatternIds: lesson.grammarPatternIds ?? fallback.grammarPatternIds,
          exerciseIds: lesson.exerciseIds ?? fallback.exerciseIds
        }
      : lesson;
  });

  const patchedExercises = state.exercises.map((exercise) => {
    const fallback = exerciseDefaults.get(exercise.id);
    return fallback
      ? {
          ...fallback,
          ...exercise,
          prompt: fallback.prompt,
          expectedOutputs: fallback.expectedOutputs,
          allowedVariants: fallback.allowedVariants,
          scoringMode: fallback.scoringMode,
          interactionMode: fallback.interactionMode,
          ttsText: exercise.ttsText ?? fallback.ttsText,
          transcript: exercise.transcript ?? fallback.transcript,
          dialogueLines: exercise.dialogueLines ?? fallback.dialogueLines,
          targetItemIds: exercise.targetItemIds ?? fallback.targetItemIds,
          hint: exercise.hint ?? fallback.hint,
          explanation: exercise.explanation ?? fallback.explanation,
          passageType: fallback.passageType,
          passageText: fallback.passageText,
          passageMeta: fallback.passageMeta
        }
      : exercise;
  });

  // Merge new entities from initialState that aren't in persisted state
  const existingLessonIds = new Set(patchedLessons.map((l) => l.id));
  const existingExerciseIds = new Set(patchedExercises.map((e) => e.id));
  const existingSectionIds = new Set(state.courseSections.map((s) => s.id));
  const existingItemIds = new Set(state.languageItems.map((i) => i.id));
  const existingGrammarIds = new Set(state.grammarPatterns.map((g) => g.id));
  const existingCanDoIds = new Set(state.canDoStatements.map((c) => c.id));
  const existingPlacementIds = new Set(state.placementTasks.map((p) => p.id));

  return {
    ...state,
    lessons: [...patchedLessons, ...initialState.lessons.filter((l) => !existingLessonIds.has(l.id))],
    exercises: [...patchedExercises, ...initialState.exercises.filter((e) => !existingExerciseIds.has(e.id))],
    courseSections: [...state.courseSections, ...initialState.courseSections.filter((s) => !existingSectionIds.has(s.id))],
    languageItems: [...state.languageItems, ...initialState.languageItems.filter((i) => !existingItemIds.has(i.id))],
    grammarPatterns: [...state.grammarPatterns, ...initialState.grammarPatterns.filter((g) => !existingGrammarIds.has(g.id))],
    canDoStatements: [...state.canDoStatements, ...initialState.canDoStatements.filter((c) => !existingCanDoIds.has(c.id))],
    placementTasks: [...state.placementTasks, ...initialState.placementTasks.filter((p) => !existingPlacementIds.has(p.id))],
    reviewSchedules: [
      ...state.reviewSchedules.map((r) => ({
        ...r,
        consecutiveSuccesses: r.consecutiveSuccesses ?? 0,
        lapsesCount: r.lapsesCount ?? 0,
      })),
      ...initialState.reviewSchedules
        .filter((r) => !state.reviewSchedules.some((existing) => existing.id === r.id))
    ]
  };
}
