import { DEFAULT_LANGUAGE_ID } from "@/lib/types";
import type { LanguageBundle } from "@/lib/content-bundle";
import { skills, SKILL_IDS } from "./skills";
import { scenarios, scenarioChunks } from "./scenarios";
import { misconceptions } from "./misconceptions";
import {
  courseSections, languageItems, grammarPatterns,
  canDoStatements, placementTasks, errorProfiles,
  allLessons, allExercises,
  CONV_ID_EXCEPTIONS, DEMO_USER_ID, defaultUser,
  LESSONS_WITH_CONVERSATION, lessonConvId,
} from "./data";

export const nlBundle: LanguageBundle = {
  languageId: DEFAULT_LANGUAGE_ID,
  supportedGenres: ["standard", "classroom_language", "scenario_attempt"],
  supportedStepTypes: [
    "instruct", "retrieval", "input", "comprehension_task", "noticing",
    "focus_on_form", "controlled_practice", "production",
    "feedback", "transfer", "reflection", "conversation",
  ],
  courseSections,
  lessons: allLessons,
  exercises: allExercises,
  languageItems,
  grammarPatterns,
  skills,
  scenarios,
  scenarioChunks,
  canDoStatements,
  placementTasks,
  errorProfiles,
  misconceptions,
};

export { SKILL_IDS, CONV_ID_EXCEPTIONS, DEMO_USER_ID, defaultUser, LESSONS_WITH_CONVERSATION, lessonConvId, misconceptions };
