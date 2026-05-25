import type {
  CanDoStatement, CourseSection, ErrorProfile, Exercise, GrammarPattern,
  LanguageId, LanguageItem, LessonGenre, LessonStepType, Lesson,
  Misconception, PlacementTask, Scenario, ScenarioChunk, Skill,
} from "@/lib/types";

/**
 * All authored content for a single target language.
 * Each language ships its own bundle; lib/data.ts assembles AppState from the
 * active bundle without knowing which language it is.
 *
 * supportedGenres / supportedStepTypes let data.ts (and future tooling) know
 * what this language actually uses — e.g. an Arabic bundle would declare
 * "alphabet" in supportedGenres; a Japanese bundle might include a "drawing"
 * step type for stroke-order practice.
 */
export interface LanguageBundle {
  languageId: LanguageId;
  supportedGenres: LessonGenre[];
  supportedStepTypes: LessonStepType[];

  courseSections: CourseSection[];
  lessons: Lesson[];
  exercises: Exercise[];
  languageItems: LanguageItem[];
  grammarPatterns: GrammarPattern[];
  skills: Skill[];
  scenarios: Scenario[];
  scenarioChunks: ScenarioChunk[];
  canDoStatements: CanDoStatement[];
  placementTasks: PlacementTask[];
  errorProfiles: ErrorProfile[];
  misconceptions: Misconception[];
}
