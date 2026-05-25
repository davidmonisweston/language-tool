import { NextResponse } from "next/server";
import { synthesizeSpeech } from "@/lib/providers/tts";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";
import { errorEnvelope } from "@/lib/errors";

export const GET = withApiAuth(async (request, { userId }) => {
  const text = request.nextUrl.searchParams.get("text")?.trim();
  const phonemeIpa = request.nextUrl.searchParams.get("ph")?.trim();
  if (!text && !phonemeIpa) {
    return badRequest("unknown", "Missing text or ph parameter");
  }
  if (text && text.length > 200) {
    return badRequest("input_too_long", "Text too long for speech synthesis.");
  }
  if (phonemeIpa && phonemeIpa.length > 16) {
    return badRequest("input_too_long", "Phoneme too long for speech synthesis.");
  }
  const voice = request.nextUrl.searchParams.get("voice") ?? undefined;
  const result = await synthesizeSpeech({ text, phonemeIpa, voice }, { userId });
  if (!result.ok) {
    return NextResponse.json(
      errorEnvelope("ai_unavailable", "Speech synthesis is temporarily unavailable."),
      { status: 502 }
    );
  }
  return new NextResponse(new Uint8Array(result.audio), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      // `private` prevents shared CDN caches from serving one learner's
      // synthesised audio to another. Browsers may still cache locally.
      "Cache-Control": "private, max-age=86400",
    },
  });
});
