// Prompt registry — every versioned prompt used by lib/providers/*.
// Importing from here (not directly from adapter files) ensures all prompts
// are visible to snapshot tests.

import { prompt as nlRubricV1 } from "./grading/nl-rubric-v1";
import { prompt as nlRubricV2 } from "./grading/nl-rubric-v2";
import { prompt as nlFeedbackExplainV1 } from "./grading/nl-feedback-explain-v1";
import { prompt as nlConversationGradeV1 } from "./grading/nl-conversation-grade-v1";

export type PromptEntry = {
  id: string;
  version: number;
  modelFamily: string;
  targetLanguage: string;
  cefrBand: string;
  template: string;
};

export const promptRegistry: Record<string, PromptEntry> = {
  "nl-rubric-grading:1": nlRubricV1,
  "nl-rubric-grading:2": nlRubricV2,
  "nl-feedback-explain:1": nlFeedbackExplainV1,
  "nl-conversation-grade:1": nlConversationGradeV1,
};

export function getPrompt(id: string, version: number): PromptEntry {
  const key = `${id}:${version}`;
  const entry = promptRegistry[key];
  if (!entry) throw new Error(`Prompt not found: ${key}`);
  return entry;
}
