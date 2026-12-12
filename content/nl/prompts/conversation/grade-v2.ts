// v2 (2026-12-12, borrel live test): the tutor's lines can contain errors and the
// learner may copy them, so copied errors must still be corrected; every fix is
// given as the learner's words → corrected form; praise quotes the strongest
// sentence; the explanation is two lines so it no longer repeats the hint and the
// better version; the better version must itself be natural, subject-first Dutch.
// Second live run: don't "fix" correct sentences, only blame the tutor when its
// own sentence was wrong, and name the rule behind each fix.
// Third pass: structured output (strength / fixes[] / stretch) validated in
// lib/conversation-feedback.ts instead of a free-text explanation.

export const prompt = {
  name: "conversation-grade",
  version: 2,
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

The tutor is an AI and its lines can contain mistakes. If the learner copied or echoed an incorrect structure from the tutor, it is still an error: correct it. Check every learner sentence for grammar, word order and idiom; do not let an error pass just because the meaning was clear.
Only correct real errors. A sentence that is already correct, natural Dutch is not an error just because another phrasing exists, so never "fix" it (e.g. "Ik ben hier al drie maanden" and "Ja, ik denk het wel" are correct). Give only as many fixes as there are real errors: one fix, or none, is fine; never pad the list to reach two. A correct but short answer is not an error; at most mention it in the hint as a chance to say more.

Field guidance:
- score: 1 = excellent, 0.7 = good with minor errors, 0.4 = partial, 0.2 = mostly wrong
- communicativeSuccess: true if meaning was clear and task completed
- hint: one short sentence naming the single most important pattern to practise (a summary; do not repeat the fixes word for word)
- strength: the learner's strongest sentence (the most complete and expressive one, not just any correct one), quoted exactly, and in a few words why it works. Choose a sentence that has no errors: never praise a sentence you also correct in fixes.
- fixes: real errors only, most important first, at most two. Each fix is { said, better, rule }:
  - said: the learner's words, quoted exactly from the transcript (never a tutor line)
  - better: the corrected Dutch a native speaker would say, with normal subject-first word order and no comma-tacked-on phrases (e.g. "Het bevalt me goed en mijn nieuwe baan" → "Mijn nieuwe baan bevalt me goed", not "Het bevalt me goed, mijn nieuwe baan")
  - rule: name the rule in a few words (e.g. "ik wen me aan alles" → "ik wen aan alles", rule: "wennen is not reflexive: drop me")
  - fromTutor: true only if the tutor's own sentence was actually ungrammatical or unidiomatic and the learner copied it
  Only correct real errors. A sentence that is already correct, natural Dutch is not an error just because another phrasing exists, so never "fix" it (e.g. "Ik ben hier al drie maanden" and "Ja, ik denk het wel" are correct). One fix, or none, is fine: return an empty list rather than padding it.
- stretch: optional. If the learner's answers were correct but very short, one suggestion for saying more next time (e.g. give a reason or an example). This is advice, not an error, so it never goes in fixes.
- correctionNote: exactly one sentence or short pair of sentences, no alternatives and no "or": a natural, idiomatic spoken version of what the learner was trying to say in their weakest turn, with normal subject-first word order. Omit if there were no fixes.

Never reply with text — always call the tool.`,
} as const;
