import { NextResponse } from "next/server";
import { gradeChunkResponse, scheduleChunkReview } from "@/lib/logic";
import { getAppStateForUser, upsertMasteryState } from "@/lib/store";
import { initialState } from "@/lib/data";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { handleApiError, badRequest } from "@/app/_lib/api";
import type { FSRSGrade, LearnerChunkProgress } from "@/lib/types";

export const POST = withApiAuth(async (request, { userId }) => {
  try {
    const body = await request.json() as {
      chunkId: string;
      mode: "recognition" | "production";
      userResponse?: string;
      selfRated?: boolean;
    };

    const { chunkId, mode } = body;
    if (!chunkId || !mode) return badRequest("not_found", "chunkId and mode are required");

    const chunk = initialState.scenarioChunks.find((c) => c.id === chunkId);
    if (!chunk) return badRequest("not_found", `Unknown chunk: ${chunkId}`);

    let grade: FSRSGrade;
    if (mode === "production") {
      if (!body.userResponse) return badRequest("not_found", "userResponse required for production mode");
      grade = gradeChunkResponse(body.userResponse, chunk.text, chunk.acceptedTranslations);
    } else {
      // Recognition: learner self-rates recall
      grade = body.selfRated ? 3 : 1;
    }

    const state = await getAppStateForUser(userId);
    const now = new Date().toISOString();
    const existing: LearnerChunkProgress = state.learnerChunkProgress.find(
      (p) => p.userId === userId && p.scenarioChunkId === chunkId
    ) ?? {
      id: `lcp-${userId}-${chunkId}`,
      userId,
      scenarioChunkId: chunkId,
      recognition: 0,
      production: 0,
      lastReviewedAt: null,
      dueAt: null,
      updatedAt: now,
    };

    const updated = scheduleChunkReview(existing, mode, grade, now);
    await upsertMasteryState(userId, { chunkProgress: [updated] });

    return NextResponse.json({
      ok: true,
      grade,
      chunkText: chunk.text,
      englishGloss: chunk.englishGloss,
      dueAt: updated.dueAt,
    });
  } catch (error) {
    return handleApiError(error);
  }
});
