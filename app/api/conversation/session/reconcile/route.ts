import { NextResponse } from "next/server";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { reconcileRealtimeSessionCost } from "@/lib/store";
import { computeOpenAiRealtimeCost, type RealtimeActualUsage } from "@/lib/providers/pricing";
import { MODELS } from "@/lib/providers/models";
import { errorEnvelope } from "@/lib/errors";

// Reconcile a realtime conversation's session-start cost ESTIMATE with the actual
// per-modality token usage the client accumulated from the Realtime API's
// response.done events. This only corrects the recorded spend for admin
// reporting — caps were already enforced when the session was allocated, so this
// route deliberately does NOT call enforceCaps. The update is scoped to the
// caller's own row (user_id + realtimeSessionId) inside the store helper.

function nonNegInt(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

export const POST = withApiAuth(async (request, { userId }) => {
  const body = (await request.json().catch(() => null)) as {
    realtimeSessionId?: unknown;
    usage?: {
      inputTextTokens?: unknown;
      inputAudioTokens?: unknown;
      outputTextTokens?: unknown;
      outputAudioTokens?: unknown;
    };
  } | null;

  if (typeof body?.realtimeSessionId !== "string" || !body.realtimeSessionId || !body.usage) {
    return NextResponse.json(
      errorEnvelope("unknown", "realtimeSessionId and usage are required."),
      { status: 400 }
    );
  }

  const usage: RealtimeActualUsage = {
    inputTextTokens: nonNegInt(body.usage.inputTextTokens),
    inputAudioTokens: nonNegInt(body.usage.inputAudioTokens),
    outputTextTokens: nonNegInt(body.usage.outputTextTokens),
    outputAudioTokens: nonNegInt(body.usage.outputAudioTokens),
  };

  // Nothing to reconcile (no usage reported) — leave the estimate in place.
  const total = usage.inputTextTokens + usage.inputAudioTokens + usage.outputTextTokens + usage.outputAudioTokens;
  if (total === 0) {
    return NextResponse.json({ ok: true, reconciled: false });
  }

  const { costEstimateGbp, inputTokens, outputTokens } = computeOpenAiRealtimeCost(
    usage,
    MODELS.openaiRealtime
  );

  await reconcileRealtimeSessionCost({
    realtimeSessionId: body.realtimeSessionId,
    userId,
    inputUnits: inputTokens,
    outputUnits: outputTokens,
    costEstimateGbp,
  });

  return NextResponse.json({ ok: true, reconciled: true });
});
