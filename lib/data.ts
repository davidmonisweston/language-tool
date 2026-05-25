import type { AppState } from "@/lib/types";
import { nlBundle, DEMO_USER_ID, defaultUser, LESSONS_WITH_CONVERSATION, lessonConvId, CONV_ID_EXCEPTIONS } from "@/content/nl";

export { DEMO_USER_ID, defaultUser, LESSONS_WITH_CONVERSATION, lessonConvId, CONV_ID_EXCEPTIONS };

export const languageItems = nlBundle.languageItems;

export const initialState: AppState = {
  users: [defaultUser],
  courseSections: nlBundle.courseSections,
  lessons: nlBundle.lessons,
  languageItems: nlBundle.languageItems,
  grammarPatterns: nlBundle.grammarPatterns,
  exercises: nlBundle.exercises,
  lessonSessions: [],
  attempts: [],
  feedbackEvents: [],
  reviewSchedules: [],
  errorProfiles: nlBundle.errorProfiles,
  canDoStatements: nlBundle.canDoStatements,
  placementTasks: nlBundle.placementTasks,
  skills: nlBundle.skills,
  scenarios: nlBundle.scenarios,
  scenarioChunks: nlBundle.scenarioChunks,
  misconceptions: nlBundle.misconceptions,
  learnerSkillProgress: [],
  learnerScenarioProgress: [],
  learnerChunkProgress: [],
};
