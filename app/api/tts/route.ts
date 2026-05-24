import { NextRequest, NextResponse } from "next/server";
import { synthesizeSpeech as synthesizeDutch } from "@/lib/providers/tts";
import { getCurrentUserId } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("text")?.trim();
  const phonemeIpa = request.nextUrl.searchParams.get("ph")?.trim();
  if (!text && !phonemeIpa) {
    return NextResponse.json({ error: "Missing text or ph parameter" }, { status: 400 });
  }
  if (text && text.length > 200) {
    return NextResponse.json({ error: "Text too long" }, { status: 400 });
  }
  if (phonemeIpa && phonemeIpa.length > 16) {
    return NextResponse.json({ error: "Phoneme too long" }, { status: 400 });
  }
  const voice = request.nextUrl.searchParams.get("voice") ?? undefined;
  const userId = await getCurrentUserId();
  const result = await synthesizeDutch(
    { text, phonemeIpa, voice },
    userId ? { userId } : undefined
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }
  return new NextResponse(new Uint8Array(result.audio), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
