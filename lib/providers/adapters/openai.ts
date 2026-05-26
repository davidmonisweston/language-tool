import { fetchWithTimeout } from "@/lib/providers/http";
import { MODELS } from "@/lib/providers/models";
import { getPrompt } from "@/prompts/index";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";

export const CONVERSATION_GRADE_PROMPT_NAME = "conversation-grade";
export const CONVERSATION_GRADE_PROMPT_VERSION = 1;
export const CONVERSATION_TUTOR_SYSTEM_PROMPT_NAME = "conversation-tutor-system";
export const CONVERSATION_TUTOR_SYSTEM_PROMPT_VERSION = 1;

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AUDIO_MODEL = MODELS.openaiAudio;
const TUTOR_VOICE = MODELS.openaiTutorVoice;

// Audio responses can take 10–20s legitimately. 25s gives headroom while
// staying below the typical 30s serverless function ceiling.
const AUDIO_TIMEOUT_MS = 25_000;

async function callAudioApi(body: Record<string, unknown>) {
  const res = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: AUDIO_TIMEOUT_MS,
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    console.error(`[openai/audio] ${res.status}: ${err.slice(0, 500)}`);
    throw new Error(`OpenAI audio API ${res.status}`);
  }
  const data = await res.json() as Record<string, unknown>;
  const msg = (data.choices as Array<{ message: Record<string, unknown> }>)?.[0]?.message;
  const fullText = (msg?.audio as Record<string, unknown>)?.transcript as string ?? "";
  const audioBase64 = (msg?.audio as Record<string, unknown>)?.data as string ?? "";

  // Extract real token counts from the usage object when available.
  const usage = data.usage as {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { audio_tokens?: number };
    completion_tokens_details?: { audio_tokens?: number };
  } | undefined;
  const audioUsage: AudioUsage | undefined = usage ? {
    audioInputTokens:  usage.prompt_tokens_details?.audio_tokens     ?? 0,
    textInputTokens:   (usage.prompt_tokens     ?? 0) - (usage.prompt_tokens_details?.audio_tokens     ?? 0),
    audioOutputTokens: usage.completion_tokens_details?.audio_tokens ?? 0,
    textOutputTokens:  (usage.completion_tokens ?? 0) - (usage.completion_tokens_details?.audio_tokens ?? 0),
  } : undefined;

  return { msg, fullText, audioBase64, audioUsage };
}

export type ConversationMessage = {
  role: "tutor" | "learner";
  text: string;
  audioBase64?: string;
};

export type AudioUsage = {
  textInputTokens: number;
  audioInputTokens: number;
  textOutputTokens: number;
  audioOutputTokens: number;
};

export type TurnResult = {
  tutorText: string;
  tutorAudioBase64: string;
  learnerTranscript: string | null;
  audioUsage?: AudioUsage;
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

function buildSystemPrompt(scenario: string, targetGrammarNote?: string, languageId: string = DEFAULT_LANGUAGE_ID): string {
  const template = getPrompt(
    CONVERSATION_TUTOR_SYSTEM_PROMPT_NAME,
    languageId,
    CONVERSATION_TUTOR_SYSTEM_PROMPT_VERSION
  ).template;
  return template
    .replace("{scenario}", scenario)
    .replace(
      "{targetGrammarNote}",
      targetGrammarNote ? `Grading note (for your awareness only, do not mention it): ${targetGrammarNote}` : ""
    );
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

  const { fullText, audioBase64, audioUsage } = await callAudioApi(body);
  const { tutorText } = parseTranscript(fullText);
  return { tutorText, tutorAudioBase64: audioBase64, learnerTranscript: null, audioUsage };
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

  const { fullText, audioBase64, audioUsage } = await callAudioApi(body);
  const { tutorText, learnerTranscript } = parseTranscript(fullText);
  return { tutorText, tutorAudioBase64: audioBase64, learnerTranscript, audioUsage };
}

export async function gradeConversation(
  transcript: ConversationMessage[],
  scenario: string,
  targetGrammarNote?: string,
  requiredWords?: string[],
  languageId: string = DEFAULT_LANGUAGE_ID,
): Promise<{ score: number; communicativeSuccess: boolean; hint: string; explanation: string; correctionNote?: string }> {
  const learnerLines = transcript.filter(m => m.role === "learner").map(m => m.text).join(" ");
  const fullTranscript = transcript.map(m => `${m.role === "tutor" ? "Tutor" : "Learner"}: ${m.text}`).join("\n");

  // Quick required-word check
  const missingWords = hitRequiredWords(learnerLines, requiredWords ?? []);

  if (!OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    return {
      score: 0.7,
      communicativeSuccess: true,
      hint: "[MOCK] Good attempt! Watch your verb endings.",
      explanation: "Mock grading — add ANTHROPIC_API_KEY or OPENAI_API_KEY for real feedback.",
    };
  }

  const template = getPrompt(
    CONVERSATION_GRADE_PROMPT_NAME,
    languageId,
    CONVERSATION_GRADE_PROMPT_VERSION
  ).template;

  const prompt = template
    .replace("{scenario}", scenario)
    .replace("{targetGrammarNote}", targetGrammarNote ? `Grammar target: ${targetGrammarNote}` : "")
    .replace("{requiredWords}", requiredWords?.length ? `Required vocabulary: ${requiredWords.join(", ")}` : "")
    .replace("{missingWords}", missingWords.length ? `Missing required words: ${missingWords.join(", ")}` : "")
    .replace("{fullTranscript}", fullTranscript);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { score: 0.6, communicativeSuccess: true, hint: "Add ANTHROPIC_API_KEY for detailed feedback.", explanation: "API key not configured." };
  }

  const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODELS.anthropicGrading,
      max_tokens: 700,
      tools: [GRADE_TOOL],
      tool_choice: { type: "tool", name: GRADE_TOOL.name },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    console.error(`[openai/grade-conversation] Anthropic ${res.status}: ${err.slice(0, 500)}`);
    throw new Error(`Anthropic grading failed: ${res.status}`);
  }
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
