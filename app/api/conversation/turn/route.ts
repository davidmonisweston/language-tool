import { NextRequest, NextResponse } from "next/server";
import { getConversationOpening as getOpeningLine, submitConversationTurn as submitLearnerTurn, ConversationMessage } from "@/lib/providers/conversation";
import { CONVERSATION_MAX_TURNS } from "@/lib/limits";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";
import { handleApiError, badRequest } from "@/app/_lib/api";

export async function POST(request: NextRequest) {
  try {
    const { history, learnerAudioBase64, scenario, targetGrammarNote, isOpening } = await request.json() as {
      history: ConversationMessage[];
      learnerAudioBase64: string | null;
      scenario: string;
      targetGrammarNote?: string;
      isOpening: boolean;
    };

    if (!isOpening && Array.isArray(history) && history.length >= CONVERSATION_MAX_TURNS) {
      return badRequest("unknown", `Conversation sessions are limited to ${CONVERSATION_MAX_TURNS} turns. Please start a new session.`);
    }

    if (isOpening) {
      const result = await getOpeningLine(scenario, "Start the conversation with a natural Dutch greeting and opening question.", targetGrammarNote);
      const ctx = await getRequestContext(request);
      await emit("conversation_started", ctx, { scenario });
      return NextResponse.json({ ok: true, ...result });
    }

    if (!learnerAudioBase64) {
      return badRequest("unknown", "learnerAudioBase64 is required for non-opening turns");
    }

    const result = await submitLearnerTurn(history, learnerAudioBase64, scenario, targetGrammarNote);
    const ctx = await getRequestContext(request);
    await emit("conversation_turn_completed", ctx, {
      turnIndex: history.length,
      learnerTranscript: result.learnerTranscript,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
