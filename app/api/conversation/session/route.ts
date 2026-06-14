import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getAppStateForUser, writeBillableUsage } from "@/lib/store";
import { getConversationTargetPhrases } from "@/lib/conversation-targets";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { fetchWithTimeout } from "@/lib/providers/http";
import { errorEnvelope } from "@/lib/errors";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";
import { getPrompt } from "@/prompts/index";
import { estimateOpenAiRealtimeSession } from "@/lib/providers/pricing";
import { realtimeTranscriptionConfig } from "@/lib/providers/transcription";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { getActiveCohortContext } from "@/lib/auth/context";
import { enforceCaps } from "@/lib/caps";
import { hasConsent } from "@/lib/auth/consent";

const REALTIME_INSTRUCTIONS_PROMPT_NAME = "conversation-realtime-instructions";
const REALTIME_INSTRUCTIONS_PROMPT_VERSION = 1;

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// Realtime SDP negotiation can take longer than a generic chat call because
// OpenAI is allocating an audio-capable session — give it a 30s ceiling.
const SDP_TIMEOUT_MS = 30_000;

export const POST = withApiAuth(async (request, { userId }) => {
  if (!OPENAI_API_KEY) {
    return NextResponse.json(
      errorEnvelope("ai_unavailable", "Conversation is temporarily unavailable."),
      { status: 503 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  const { exerciseId, sdpOffer } = contentType.includes("application/json")
    ? await request.json() as { exerciseId: string; sdpOffer: string }
    : { exerciseId: request.nextUrl.searchParams.get("exerciseId") ?? "", sdpOffer: await request.text() };

  if (!exerciseId || !sdpOffer) {
    return NextResponse.json(
      errorEnvelope("unknown", "exerciseId and sdpOffer are required."),
      { status: 400 }
    );
  }

  const state = await getAppStateForUser(userId);
  const exercise = state.exercises.find(e => e.id === exerciseId);
  if (!exercise?.conversationConfig) {
    return NextResponse.json(
      errorEnvelope("not_found", "Exercise not found or has no conversation config."),
      { status: 404 }
    );
  }
  const lesson = state.lessons.find(l => l.id === exercise.lessonId);
  const languageId = exercise.languageId ?? lesson?.languageId ?? DEFAULT_LANGUAGE_ID;
  const targetVocabulary = getConversationTargetPhrases(lesson?.itemIds ?? exercise.targetItemIds);

  // Known-vocabulary scope = lessons this user has completed plus the current one.
  // state.lessonSessions is already filtered to `userId` by getAppStateForUser.
  const completedLessonIds = new Set(
    state.lessonSessions
      .filter(s => s.state === "completed")
      .map(s => s.lessonId)
  );
  const knownLessonIds = new Set([...completedLessonIds, exercise.lessonId]);
  const knownItemIdSet = new Set(
    state.lessons
      .filter(l => knownLessonIds.has(l.id))
      .flatMap(l => l.itemIds)
  );
  const knownLemmas = state.languageItems
    .filter(item => knownItemIdSet.has(item.id))
    .map(item => item.lemma)
    .filter(Boolean)
    .slice(0, 250);

  const { scenario, turns, targetGrammarNote, openingInstruction } = exercise.conversationConfig;

  const template = getPrompt(
    REALTIME_INSTRUCTIONS_PROMPT_NAME,
    languageId,
    REALTIME_INSTRUCTIONS_PROMPT_VERSION
  ).template;

  const defaultOpening = "Begin with a warm greeting and ask one single question to start the conversation. Do not ask multiple questions at once.";
  const instructions = template
    .replace(/\{scenario\}/g, scenario)
    .replace(/\{turns\}/g, String(turns))
    .replace("{openingInstruction}", openingInstruction ?? defaultOpening)
    .replace(
      "{targetVocabularyLine}",
      targetVocabulary.length ? `Target vocabulary to encourage: ${targetVocabulary.join(", ")}.` : ""
    )
    .replace(
      "{targetVocabularyNudge}",
      targetVocabulary.length ? "Try to nudge the learner to use one or two of those words naturally when relevant." : ""
    )
    .replace(
      "{targetGrammarNote}",
      targetGrammarNote ? `Grammar to listen for: ${targetGrammarNote}` : ""
    )
    .replace(
      "{knownVocabularyConstraint}",
      knownLemmas.length
        ? `Vocabulary constraint: This learner knows the following words in the target language: ${knownLemmas.join(", ")}. Use these words whenever possible. You may use 1–2 unfamiliar content words per turn if they arise naturally, but aim for at least 95% of your content vocabulary to come from this list.`
        : ""
    )
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .join("\n");

  const sessionConfig = {
    type: "realtime",
    model: MODELS.openaiRealtime,
    instructions,
    output_modalities: ["audio"],
    audio: {
      input: {
        format: { type: "audio/pcm", rate: 24000 },
        transcription: realtimeTranscriptionConfig(languageId, MODELS.openaiTranscription),
        turn_detection: {
          type: "server_vad",
          threshold: 0.6,
          silence_duration_ms: 2000,
          prefix_padding_ms: 500,
          create_response: true,
          interrupt_response: false,
        },
      },
      output: {
        format: { type: "audio/pcm", rate: 24000 },
        voice: MODELS.openaiRealtimeVoice,
      },
    },
  };

  // Realtime conversation streams the learner's audio to OpenAI for
  // transcription, so it requires speech-processing consent (optional/revocable).
  if (!(await hasConsent(userId, "speech_processing"))) {
    return NextResponse.json(
      errorEnvelope("consent_required", "Conversation practice needs your consent to process audio. Enable speech processing in Settings."),
      { status: 403 }
    );
  }

  // Enforce caps before allocating a paid realtime session.
  await enforceCaps(userId, BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION);

  const formData = new FormData();
  formData.set("sdp", sdpOffer);
  formData.set("session", JSON.stringify(sessionConfig));

  const sdpRes = await fetchWithTimeout("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: formData,
    timeoutMs: SDP_TIMEOUT_MS,
  });

  if (!sdpRes.ok) {
    const errBody = await sdpRes.text().catch(() => "");
    console.error(`[conversation/session] OpenAI SDP ${sdpRes.status}: ${errBody.slice(0, 500)}`);
    return NextResponse.json(
      errorEnvelope("ai_unavailable", "Conversation is temporarily unavailable."),
      { status: 502 }
    );
  }

  const sdpAnswer = await sdpRes.text();

  // Write a cost ESTIMATE for this realtime session now (configured turns), tagged
  // with a session id so the client can reconcile it to actual usage once the
  // conversation ends (see /api/conversation/session/reconcile). The estimate is
  // what cap enforcement above ran against; reconciliation only corrects the
  // recorded spend, never the gate.
  const realtimeSessionId = randomUUID();
  const cohortCtx = await getActiveCohortContext(userId).catch(() => ({ organisationId: null, cohortId: null }));
  const est = estimateOpenAiRealtimeSession(turns, instructions.length, MODELS.openaiRealtime);
  await writeBillableUsage({
    userId,
    organisationId: cohortCtx.organisationId,
    cohortId: cohortCtx.cohortId,
    service: "openai",
    model: MODELS.openaiRealtime,
    operation: BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION,
    inputUnits: est.estimatedInputTokens,
    outputUnits: est.estimatedOutputTokens,
    costEstimateGbp: est.costEstimateGbp,
    relatedTable: "realtime_session",
    relatedId: realtimeSessionId,
  });

  return NextResponse.json({ sdpAnswer, sessionConfig, realtimeSessionId });
});
