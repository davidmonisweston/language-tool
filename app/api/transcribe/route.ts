import { NextResponse } from "next/server";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";
import { AUDIO_MAX_BASE64_BYTES } from "@/lib/limits";
import { fetchWithTimeout } from "@/lib/providers/http";
import { errorEnvelope } from "@/lib/errors";
import { MODELS } from "@/lib/providers/models";
import { resolveTranscriptionLanguage, transcriptionSteerPrompt } from "@/lib/providers/transcription";

// Per-blob byte ceiling that matches AUDIO_MAX_BASE64_BYTES once decoded
// from base64. Base64 encodes 3 bytes per 4 characters, so the raw upload
// limit is ~3/4 of the base64 limit. Keeping the same ceiling is safe and
// stricter than necessary, which is the side we want to err on.
const AUDIO_UPLOAD_MAX_BYTES = AUDIO_MAX_BASE64_BYTES;

export const POST = withApiAuth(async (request) => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      errorEnvelope("ai_unavailable", "Transcription is temporarily unavailable."),
      { status: 503 }
    );
  }

  const formData = await request.formData();
  const audio = formData.get("audio");
  if (!audio || !(audio instanceof Blob)) {
    return badRequest("unknown", "Missing audio field.");
  }
  if (audio.size > AUDIO_UPLOAD_MAX_BYTES) {
    return badRequest("audio_too_large", "Audio upload is too long. Please record a shorter clip.");
  }

  const language = resolveTranscriptionLanguage(formData.get("language"));

  const outgoing = new FormData();
  outgoing.append("file", audio, "audio.webm");
  outgoing.append("model", MODELS.openaiTranscription);
  outgoing.append("language", language);
  // Bias the transcription model toward the target language. The `language`
  // param alone is underweighted for short clips and drifts to a close language
  // (Dutch → Afrikaans); a representative steering prompt disambiguates.
  const steer = transcriptionSteerPrompt(language);
  if (steer) outgoing.append("prompt", steer);

  const res = await fetchWithTimeout("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: outgoing,
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error(`[transcribe] OpenAI ${res.status}: ${errBody.slice(0, 500)}`);
    return NextResponse.json(
      errorEnvelope("ai_unavailable", "Transcription is temporarily unavailable."),
      { status: 502 }
    );
  }

  const data = await res.json() as { text?: string };
  return NextResponse.json({ transcript: data.text?.trim() ?? "" });
});
