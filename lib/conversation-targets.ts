import type { CEFRBand } from "@/lib/types";
import { languageItems } from "@/lib/data";

export function getConversationTargetPhrases(itemIds: string[]): string[] {
  const phrases = itemIds
    .map((id) => languageItems.find((item) => item.id === id)?.text ?? "")
    .map((text) => text.replace(/[.!?]+$/u, "").trim())
    .filter((text) => text.length > 0);

  return [...new Set(phrases)];
}

export const REALTIME_INSTRUCTIONS_PROMPT_NAME = "conversation-realtime-instructions";
export const REALTIME_INSTRUCTIONS_PROMPT_VERSION = 2;

const DEFAULT_OPENING =
  "Begin with a warm greeting and ask one single question to start the conversation. Do not ask multiple questions at once.";

/** Speaking level for the realtime tutor, from the lesson's course band. */
export function tutorLevelForBand(band: CEFRBand | undefined): string {
  switch (band) {
    case "Intro":
      return "A1";
    case "A1 Review":
      return "A1–A2";
    case "A2 Consolidation":
      return "A2";
    case "B1 Bridge":
      return "A2–B1";
    default:
      return "A1–A2";
  }
}

export type RealtimeInstructionInput = {
  scenario: string;
  turns: number;
  level: string;
  openingInstruction?: string;
  targetVocabulary: string[];
  targetGrammarNote?: string;
  knownLemmas: string[];
};

/** Fill the realtime tutor template. Empty optional lines are dropped. */
export function buildRealtimeInstructions(template: string, input: RealtimeInstructionInput): string {
  const { scenario, turns, level, openingInstruction, targetVocabulary, targetGrammarNote, knownLemmas } = input;
  return template
    .replace(/\{scenario\}/g, scenario)
    .replace(/\{turns\}/g, String(turns))
    .replace(/\{level\}/g, level)
    .replace("{openingInstruction}", openingInstruction ?? DEFAULT_OPENING)
    .replace(
      "{targetVocabularyLine}",
      targetVocabulary.length ? `Target vocabulary for the learner to practise: ${targetVocabulary.join(", ")}.` : ""
    )
    .replace(
      "{targetVocabularyNudge}",
      targetVocabulary.length
        ? "Ask questions that give the learner a natural opening to use these phrases themselves. Use each target phrase yourself at most once in the whole conversation, and never two in the same turn."
        : ""
    )
    .replace("{targetGrammarNote}", targetGrammarNote ? `Grammar to listen for: ${targetGrammarNote}` : "")
    .replace(
      "{knownVocabularyConstraint}",
      knownLemmas.length
        ? `Vocabulary constraint: This learner knows the following words in the target language: ${knownLemmas.join(", ")}. Use these words whenever possible. You may use 1–2 unfamiliar content words per turn if they arise naturally, but aim for at least 95% of your content vocabulary to come from this list.`
        : ""
    )
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .join("\n");
}
