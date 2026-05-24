// Mock adapter — deterministic responses for offline dev and CI.
// Enabled via PROVIDER_MOCK=true environment variable.

import type { Exercise } from "@/lib/types";
import type { RubricEvaluation } from "@/lib/providers/adapters/anthropic";
import type { PronunciationOutcome } from "@/lib/providers/adapters/azure-speech";
import type { TtsOutcome } from "@/lib/providers/adapters/azure-speech";

export function isMockEnabled(): boolean {
  return process.env.PROVIDER_MOCK === "true";
}

export function mockRubricGrade(_exercise: Exercise, _input: string): RubricEvaluation {
  return {
    correctnessScore: 0.8,
    communicativeSuccess: true,
    targetError: "none",
    gradingSource: "anthropic",
    hint: "[MOCK] Good answer.",
    explanation: "[MOCK] Mock grading active. Set PROVIDER_MOCK=false for real feedback.",
  };
}

export function mockPronunciationResult(referenceText: string): PronunciationOutcome {
  const words = referenceText
    .replace(/[!?.,;:'"]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ({ word: word.toLowerCase(), accuracy: 80, errorType: "None" as const }));
  return {
    ok: true,
    result: {
      transcript: referenceText,
      scores: { accuracy: 80, fluency: 78, completeness: 97, pronunciation: 78 },
      words,
    },
  };
}

export function mockTts(): TtsOutcome {
  // Return a minimal silent MP3 (44 bytes) so audio elements don't error
  const silentMp3 = Buffer.from(
    "fffb9000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
    "hex"
  );
  return { ok: true, audio: silentMp3, contentType: "audio/mpeg" };
}

export function mockConversationGrade(): {
  score: number;
  communicativeSuccess: boolean;
  hint: string;
  explanation: string;
} {
  return {
    score: 0.7,
    communicativeSuccess: true,
    hint: "[MOCK] Keep practising.",
    explanation: "[MOCK] Mock grading active.",
  };
}
