const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AUDIO_MODEL = process.env.OPENAI_AUDIO_MODEL ?? "gpt-4o-audio-preview";
const TUTOR_VOICE = "nova";

export type ConversationMessage = {
  role: "tutor" | "learner";
  text: string;
  audioBase64?: string;
};

export type TurnResult = {
  tutorText: string;
  tutorAudioBase64: string;
  learnerTranscript: string | null;
};

const MOCK_OPENING: TurnResult = {
  tutorText: "[MOCK] Goedemorgen! Hoe gaat het met u?",
  tutorAudioBase64: "",
  learnerTranscript: null,
};
const MOCK_REPLY: TurnResult = {
  tutorText: "[MOCK] Wat leuk! En woont u al lang in Nederland?",
  tutorAudioBase64: "",
  learnerTranscript: "[MOCK] Learner said something in Dutch.",
};

function normalizeLooseText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns the required words NOT found in the turn text (missing words). Pure, no I/O. */
export function hitRequiredWords(turnText: string, requiredWords: string[]): string[] {
  const normalized = normalizeLooseText(turnText);
  return requiredWords.filter((word) => {
    const normalizedWord = normalizeLooseText(word);
    return normalizedWord ? !normalized.includes(normalizedWord) : false;
  });
}

const GRADE_TOOL = {
  name: "submit_conversation_grade",
  description: "Return a structured grade for the learner's turns in the conversation.",
  input_schema: {
    type: "object" as const,
    properties: {
      score: { type: "number", minimum: 0, maximum: 1 },
      communicativeSuccess: { type: "boolean" },
      hint: { type: "string", maxLength: 200 },
      explanation: { type: "string", maxLength: 600 },
      correctionNote: { type: "string", maxLength: 300 }
    },
    required: ["score", "communicativeSuccess", "hint", "explanation"]
  }
};

function buildSystemPrompt(scenario: string, targetGrammarNote?: string): string {
  return [
    "You are a friendly Dutch native speaker having a short conversation with a Dutch language learner.",
    "Speak ONLY in Dutch. Keep your language simple (A1–A2 level). Use short sentences (1–2 per turn).",
    scenario,
    "IMPORTANT: When the learner speaks to you in audio, start your reply with a transcription of what you heard, formatted exactly like this: [LEARNER: their words here]. Then add a blank line and continue with your Dutch response.",
    "If you did not understand the learner, write [LEARNER: (unclear)] and gently ask them to repeat.",
    targetGrammarNote ? `Grading note (for your awareness only, do not mention it): ${targetGrammarNote}` : "",
  ].filter(Boolean).join("\n");
}

export function parseTranscript(tutorFullText: string): { learnerTranscript: string | null; tutorText: string } {
  const start = tutorFullText.indexOf("[LEARNER:");
  const end = start !== -1 ? tutorFullText.indexOf("]", start) : -1;
  const learnerTranscript = start !== -1 && end !== -1 ? tutorFullText.slice(start + 9, end).trim() : null;
  const tutorText = start !== -1 && end !== -1
    ? (tutorFullText.slice(0, start) + tutorFullText.slice(end + 1)).trim()
    : tutorFullText.trim();
  return { learnerTranscript, tutorText };
}

export async function getOpeningLine(
  scenario: string,
  openingInstruction: string,
  targetGrammarNote?: string,
): Promise<TurnResult> {
  if (!OPENAI_API_KEY) return MOCK_OPENING;

  const body = {
    model: AUDIO_MODEL,
    modalities: ["text", "audio"],
    audio: { voice: TUTOR_VOICE, format: "wav" },
    messages: [
      { role: "system", content: buildSystemPrompt(scenario, targetGrammarNote) },
      { role: "user", content: openingInstruction },
    ],
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`OpenAI audio API ${res.status}: ${err.slice(0, 200)}`);
  }

  const data = await res.json() as Record<string, unknown>;
  const msg = (data.choices as Array<{ message: Record<string, unknown> }>)?.[0]?.message;
  const fullText = (msg?.audio as Record<string, unknown>)?.transcript as string ?? "";
  const { tutorText } = parseTranscript(fullText);
  const audioBase64 = (msg?.audio as Record<string, unknown>)?.data as string ?? "";

  return { tutorText, tutorAudioBase64: audioBase64, learnerTranscript: null };
}

export async function submitLearnerTurn(
  history: ConversationMessage[],
  learnerAudioBase64: string,
  scenario: string,
  targetGrammarNote?: string,
): Promise<TurnResult> {
  if (!OPENAI_API_KEY) return MOCK_REPLY;

  // Build message list: system + alternating turns from history + learner audio
  const messages: Record<string, unknown>[] = [
    { role: "system", content: buildSystemPrompt(scenario, targetGrammarNote) },
  ];

  for (const msg of history) {
    if (msg.role === "tutor") {
      messages.push({ role: "assistant", content: msg.text });
    } else {
      messages.push({ role: "user", content: msg.text });
    }
  }

  // Add current learner audio turn
  messages.push({
    role: "user",
    content: [{ type: "input_audio", input_audio: { data: learnerAudioBase64.includes(",") ? learnerAudioBase64.split(",")[1] : learnerAudioBase64, format: "wav" } }],
  });

  const body = {
    model: AUDIO_MODEL,
    modalities: ["text", "audio"],
    audio: { voice: TUTOR_VOICE, format: "wav" },
    messages,
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`OpenAI audio API ${res.status}: ${err.slice(0, 200)}`);
  }

  const data = await res.json() as Record<string, unknown>;
  const msg = (data.choices as Array<{ message: Record<string, unknown> }>)?.[0]?.message;
  const fullText = (msg?.audio as Record<string, unknown>)?.transcript as string ?? "";
  const { tutorText, learnerTranscript } = parseTranscript(fullText);
  const audioBase64 = (msg?.audio as Record<string, unknown>)?.data as string ?? "";

  return { tutorText, tutorAudioBase64: audioBase64, learnerTranscript };
}

export async function gradeConversation(
  transcript: ConversationMessage[],
  scenario: string,
  targetGrammarNote?: string,
  requiredWords?: string[],
): Promise<{ score: number; communicativeSuccess: boolean; hint: string; explanation: string; correctionNote?: string }> {
  const learnerLines = transcript.filter(m => m.role === "learner").map(m => m.text).join(" ");
  const fullTranscript = transcript.map(m => `${m.role === "tutor" ? "Tutor" : "Learner"}: ${m.text}`).join("\n");

  // Quick required-word check
  const normalizedLearnerLines = normalizeLooseText(learnerLines);
  const missingWords = hitRequiredWords(learnerLines, requiredWords ?? []);

  if (!OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    return {
      score: 0.7,
      communicativeSuccess: true,
      hint: "[MOCK] Good attempt! Watch your verb endings.",
      explanation: "Mock grading — add ANTHROPIC_API_KEY or OPENAI_API_KEY for real feedback.",
    };
  }

  const prompt = `You are grading a Dutch language learner's performance in a spoken conversation exercise. The transcript below was produced by speech recognition from live audio — treat it as spoken Dutch, not written text. Do not penalise for missing punctuation, capitalisation, or informal spoken patterns. Do not suggest the learner "write" anything — all feedback should be framed as spoken language advice (e.g. "say", "use", "try saying").

Scenario: ${scenario}
${targetGrammarNote ? `Grammar target: ${targetGrammarNote}` : ""}
${requiredWords?.length ? `Required vocabulary: ${requiredWords.join(", ")}` : ""}
${missingWords.length ? `Missing required words: ${missingWords.join(", ")}` : ""}

Full conversation (spoken, transcribed):
${fullTranscript}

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

Never reply with text — always call the tool.`;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { score: 0.6, communicativeSuccess: true, hint: "Add ANTHROPIC_API_KEY for detailed feedback.", explanation: "API key not configured." };
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001",
      max_tokens: 700,
      tools: [GRADE_TOOL],
      tool_choice: { type: "tool", name: GRADE_TOOL.name },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) throw new Error(`Anthropic grading failed: ${res.status}`);
  const data = await res.json() as { content?: Array<{ type: string; name?: string; input?: Record<string, unknown> }> };
  const toolUse = data.content?.find((entry) => entry.type === "tool_use" && entry.name === GRADE_TOOL.name);
  if (!toolUse?.input) {
    return {
      score: 0.5,
      communicativeSuccess: true,
      hint: "Feedback was unavailable for this attempt — try again for structured guidance.",
      explanation: "The grader did not return a structured response.",
    };
  }
  const parsed = toolUse.input as {
    score?: number;
    communicativeSuccess?: boolean;
    hint?: string;
    explanation?: string;
    correctionNote?: string;
  };
  return {
    score: typeof parsed.score === "number" ? parsed.score : 0.5,
    communicativeSuccess: parsed.communicativeSuccess ?? true,
    hint: parsed.hint ?? "Keep practising the target sounds.",
    explanation: parsed.explanation ?? "No explanation provided.",
    correctionNote: parsed.correctionNote,
  };
}
