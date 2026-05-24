import { NextRequest, NextResponse } from "next/server";
import { getConversationOpening as getOpeningLine, submitConversationTurn as submitLearnerTurn, ConversationMessage } from "@/lib/providers/conversation";

export async function POST(request: NextRequest) {
  try {
    const { history, learnerAudioBase64, scenario, targetGrammarNote, isOpening } = await request.json() as {
      history: ConversationMessage[];
      learnerAudioBase64: string | null;
      scenario: string;
      targetGrammarNote?: string;
      isOpening: boolean;
    };

    if (isOpening) {
      const result = await getOpeningLine(scenario, "Start the conversation with a natural Dutch greeting and opening question.", targetGrammarNote);
      return NextResponse.json(result);
    }

    if (!learnerAudioBase64) {
      return NextResponse.json({ error: "learnerAudioBase64 is required for non-opening turns" }, { status: 400 });
    }

    const result = await submitLearnerTurn(history, learnerAudioBase64, scenario, targetGrammarNote);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Conversation turn failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
