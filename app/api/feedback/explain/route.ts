import { NextRequest, NextResponse } from "next/server";
import { explainFeedback as answerFeedbackQuestionWithAnthropic } from "@/lib/providers/grading";
import { getCurrentUserId } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const userId = await getCurrentUserId();
    const answer = await answerFeedbackQuestionWithAnthropic(
      {
        exercise: payload.exercise,
        learnerInput: String(payload.learnerInput ?? ""),
        feedback: payload.feedback,
        question: String(payload.question ?? "Explain this feedback.")
      },
      userId ? { userId } : undefined
    );
    return NextResponse.json({ answer });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not explain that feedback.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
