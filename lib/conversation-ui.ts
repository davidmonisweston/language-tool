/**
 * Which learner status to show during a live conversation. While the tutor is
 * speaking nothing is shown for the learner, so the screen never says
 * "Tutor speaking" and "Your turn" at the same time.
 */
export function learnerStatusKey(s: { tutorSpeaking: boolean; learnerSpeaking: boolean }): "listening" | "yourTurn" | null {
  if (s.learnerSpeaking) return "listening";
  if (s.tutorSpeaking) return null;
  return "yourTurn";
}

/** Trim the grader's "Fix:" line to at most `max` corrections ("…" → "…"; "…" → "…"). */
export function limitFixes(explanation: string, max = 2): string {
  return explanation
    .split("\n")
    .map((line) => {
      if (!line.startsWith("Fix:")) return line;
      const parts = line.split(/;\s+(?=["“„])/u);
      return parts.length > max ? parts.slice(0, max).join("; ") : line;
    })
    .join("\n");
}
