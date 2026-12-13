import type { FeedbackEvent } from "@/lib/types";

export interface RevisionGuidance {
  corrections: { said: string; better: string }[];
  /** A full model answer, when one exists. */
  model?: string;
}

const MIN_MODEL_WORDS = 3;

/**
 * What the revision step shows about the answer being revised: the concrete
 * corrections, and a model answer only when it is a real sentence. Answer keys
 * for open tasks are key-word lists, so their first entry ("ik") is no model.
 */
export function revisionGuidance(
  feedback: Pick<FeedbackEvent, "modelAnswer" | "annotatedAnswer">
): RevisionGuidance {
  const corrections = (feedback.annotatedAnswer?.spans ?? [])
    .filter((span) => span.status === "issue" && span.suggestion && span.suggestion.trim() !== span.text.trim())
    .map((span) => ({ said: span.text.trim(), better: span.suggestion!.trim() }));
  const model = feedback.modelAnswer?.trim();
  const isRealModel = !!model && model !== "Model answer unavailable." && model.split(/\s+/).length >= MIN_MODEL_WORDS;
  return { corrections, model: isRealModel ? model : undefined };
}
