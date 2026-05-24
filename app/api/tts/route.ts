import { NextRequest, NextResponse } from "next/server";
import { synthesizeSpeech as synthesizeDutch } from "@/lib/providers/tts";
import { getCurrentUserId } from "@/lib/auth/session";
import { badRequest } from "@/app/_lib/api";
import { errorEnvelope } from "@/lib/errors";

export async function GET(request: NextRequest) {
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
  const userId = await getCurrentUserId();
  const result = await synthesizeDutch(
    { text, phonemeIpa, voice },
    userId ? { userId } : undefined
  );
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
      "Cache-Control": "public, max-age=86400",
    },
  });
}
