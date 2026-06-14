import { NextResponse } from "next/server";
import { getConversationOpening as getOpeningLine, submitConversationTurn as submitLearnerTurn, ConversationMessage } from "@/lib/providers/conversation";
import { AUDIO_MAX_BASE64_BYTES, CONVERSATION_MAX_TURNS } from "@/lib/limits";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";
import { errorEnvelope } from "@/lib/errors";
import { hasConsent } from "@/lib/auth/consent";

export const POST = withApiAuth(async (request, { userId }) => {
  const { history, learnerAudioBase64, scenario, targetGrammarNote, openingInstruction, isOpening } = await request.json() as {
    history: ConversationMessage[];
    learnerAudioBase64: string | null;
    scenario: string;
    targetGrammarNote?: string;
    openingInstruction?: string;
    isOpening: boolean;
  };

  if (typeof scenario !== "string" || scenario.length === 0 || scenario.length > 2_000) {
    return badRequest("unknown", "Invalid scenario.");
  }

  if (!isOpening && Array.isArray(history) && history.length >= CONVERSATION_MAX_TURNS) {
    return badRequest("unknown", `Conversation sessions are limited to ${CONVERSATION_MAX_TURNS} turns. Please start a new session.`);
  }

  if (isOpening) {
    const defaultOpening = "Start the conversation with a natural greeting and a single opening question in the target language. Do not ask multiple questions at once.";
    const result = await getOpeningLine(scenario, openingInstruction ?? defaultOpening, targetGrammarNote, { userId });
    const ctx = await getRequestContext(request);
    await emit("conversation_started", ctx, { scenario });
    return NextResponse.json({ ok: true, ...result });
  }

  if (!learnerAudioBase64 || typeof learnerAudioBase64 !== "string") {
    return badRequest("unknown", "learnerAudioBase64 is required for non-opening turns");
  }
  if (learnerAudioBase64.length > AUDIO_MAX_BASE64_BYTES) {
    return badRequest("audio_too_large", "Audio submission is too long. Please record a shorter clip.");
  }

  // Require speech-processing consent before sending the learner's audio to a
  // third party (optional at onboarding, and revocable).
  if (!(await hasConsent(userId, "speech_processing"))) {
    return NextResponse.json(
      errorEnvelope("consent_required", "Speaking practice needs your consent to process audio. Enable speech processing in Settings."),
      { status: 403 }
    );
  }

  const result = await submitLearnerTurn(history ?? [], learnerAudioBase64, scenario, targetGrammarNote, { userId });
  const ctx = await getRequestContext(request);
  await emit("conversation_turn_completed", ctx, {
    turnIndex: history?.length ?? 0,
    learnerTranscript: result.learnerTranscript,
  });
  return NextResponse.json({ ok: true, ...result });
});
