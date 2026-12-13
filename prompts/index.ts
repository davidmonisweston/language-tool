// Prompt registry — every versioned prompt used by lib/providers/*.
// Importing from here (not directly from adapter files) ensures all prompts
// are visible to snapshot tests.
//
// Registry keys are `${targetLanguage}:${name}:${version}` so adding a new
// language is purely additive: drop a new prompt file in, register it under
// its language code, no changes needed in call sites that already pass the
// learner's language.

import { prompt as nlRubricV1 } from "../content/nl/prompts/grading/rubric-v1";
import { prompt as nlRubricV2 } from "../content/nl/prompts/grading/rubric-v2";
import { prompt as nlRubricV3 } from "../content/nl/prompts/grading/rubric-v3";
import { prompt as nlRubricV4 } from "../content/nl/prompts/grading/rubric-v4";
import { prompt as nlRubricV5 } from "../content/nl/prompts/grading/rubric-v5";
import { prompt as nlRubricV6 } from "../content/nl/prompts/grading/rubric-v6";
import { prompt as nlFeedbackExplainV1 } from "../content/nl/prompts/grading/feedback-explain-v1";
import { prompt as nlFeedbackExplainV2 } from "../content/nl/prompts/grading/feedback-explain-v2";
import { prompt as nlDiagnosticV1 } from "../content/nl/prompts/grading/diagnostic-v1";
import { prompt as nlReflectionV1 } from "../content/nl/prompts/grading/reflection-v1";
import { prompt as nlConversationGradeV1 } from "../content/nl/prompts/conversation/grade-v1";
import { prompt as nlConversationGradeV2 } from "../content/nl/prompts/conversation/grade-v2";
import { prompt as nlConversationTutorSystemV1 } from "../content/nl/prompts/conversation/tutor-system-v1";
import { prompt as nlConversationRealtimeInstructionsV1 } from "../content/nl/prompts/conversation/realtime-instructions-v1";
import { prompt as nlConversationRealtimeInstructionsV2 } from "../content/nl/prompts/conversation/realtime-instructions-v2";
import { prompt as nlTranscriptionSteerV1 } from "../content/nl/prompts/transcription/steer-v1";

export type PromptEntry = {
  /** Language-neutral identifier (e.g. "rubric-grading"). */
  name: string;
  version: number;
  modelFamily: string;
  /** BCP-47-ish language code this prompt targets (e.g. "nl", "de"). */
  targetLanguage: string;
  cefrBand: string;
  template: string;
};

function key(name: string, language: string, version: number): string {
  return `${language}:${name}:${version}`;
}

export const promptRegistry: Record<string, PromptEntry> = Object.fromEntries(
  [
    nlRubricV1,
    nlRubricV2,
    nlRubricV3,
    nlRubricV4,
    nlRubricV5,
    nlRubricV6,
    nlFeedbackExplainV1,
    nlFeedbackExplainV2,
    nlDiagnosticV1,
    nlReflectionV1,
    nlConversationGradeV1,
    nlConversationGradeV2,
    nlConversationTutorSystemV1,
    nlConversationRealtimeInstructionsV1,
    nlConversationRealtimeInstructionsV2,
    nlTranscriptionSteerV1,
  ].map((entry) => [key(entry.name, entry.targetLanguage, entry.version), entry])
);

export function getPrompt(name: string, language: string, version: number): PromptEntry {
  const k = key(name, language, version);
  const entry = promptRegistry[k];
  if (!entry) throw new Error(`Prompt not found: ${k}`);
  return entry;
}

/** Like getPrompt but returns null instead of throwing when absent. */
export function getPromptIfExists(name: string, language: string, version: number): PromptEntry | null {
  return promptRegistry[key(name, language, version)] ?? null;
}
