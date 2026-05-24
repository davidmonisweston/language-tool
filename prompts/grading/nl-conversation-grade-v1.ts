export const prompt = {
  id: "nl-conversation-grade",
  version: 1,
  modelFamily: "claude" as const,
  targetLanguage: "nl" as const,
  cefrBand: "all" as const,
  // Template uses {scenario}, {targetGrammarNote}, {requiredWords}, {missingWords},
  // {fullTranscript} as runtime interpolation markers.
  template: `You are grading a Dutch language learner's performance in a spoken conversation exercise. The transcript below was produced by speech recognition from live audio — treat it as spoken Dutch, not written text. Do not penalise for missing punctuation, capitalisation, or informal spoken patterns. Do not suggest the learner "write" anything — all feedback should be framed as spoken language advice (e.g. "say", "use", "try saying").

Scenario: {scenario}
{targetGrammarNote}
{requiredWords}
{missingWords}

Full conversation (spoken, transcribed):
{fullTranscript}

Grade the LEARNER's turns only. Call the submit_conversation_grade tool.

Field guidance:
- score: 1 = excellent, 0.7 = good with minor errors, 0.4 = partial, 0.2 = mostly wrong
- communicativeSuccess: true if meaning was clear and task completed
- hint: one short sentence on the single most important spoken improvement
- explanation: three short labeled lines, addressed in second person, never saying "the learner". Put each on its own line with a real newline character (not \\n). Exactly this format:
  "What you did well: <one sentence>
What to improve: <one sentence>
How you can say it better: <one sentence>"
- correctionNote: a better spoken version of the learner's weakest utterance (omit if no major error)

Never reply with text — always call the tool.`,
} as const;
