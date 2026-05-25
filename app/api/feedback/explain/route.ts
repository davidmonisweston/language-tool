import { NextResponse } from "next/server";
import { explainFeedback as answerFeedbackQuestionWithAnthropic } from "@/lib/providers/grading";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";
import { getActiveCohortContext } from "@/lib/auth/context";
import type { Exercise, FeedbackEvent } from "@/lib/types";

const MAX_QUESTION_CHARS = 500;
const MAX_LEARNER_INPUT_CHARS = 2_000;

export const POST = withApiAuth(async (request, { userId }) => {
  const payload = await request.json() as {
    exercise?: Exercise;
    learnerInput?: string;
    feedback?: FeedbackEvent;
    question?: string;
  };

  if (!payload?.exercise?.id || !payload?.feedback) {
    return badRequest("unknown", "exercise and feedback are required.");
  }
  const question = String(payload.question ?? "Explain this feedback.").trim();
  if (question.length === 0 || question.length > MAX_QUESTION_CHARS) {
    return badRequest("input_too_long", `Questions must be 1–${MAX_QUESTION_CHARS} characters.`);
  }
  const learnerInput = String(payload.learnerInput ?? "");
  if (learnerInput.length > MAX_LEARNER_INPUT_CHARS) {
    return badRequest("input_too_long", "Learner input is too long to explain.");
  }

  const cohortCtx = await getActiveCohortContext(userId);
  const answer = await answerFeedbackQuestionWithAnthropic(
    {
      exercise: payload.exercise,
      learnerInput,
      feedback: payload.feedback,
      question,
    },
    { userId, organisationId: cohortCtx.organisationId, cohortId: cohortCtx.cohortId }
  );
  return NextResponse.json({ ok: true, answer });
});
