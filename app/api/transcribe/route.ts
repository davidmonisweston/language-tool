import { NextResponse } from "next/server";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";
import { AUDIO_MAX_BASE64_BYTES } from "@/lib/limits";
import { fetchWithTimeout } from "@/lib/providers/http";
import { errorEnvelope } from "@/lib/errors";
import { MODELS } from "@/lib/providers/models";
import { resolveTranscriptionLanguage, transcriptionSteerPrompt } from "@/lib/providers/transcription";
import { writeBillableUsage } from "@/lib/store";
import { enforceCaps } from "@/lib/caps";
import { hasConsent } from "@/lib/auth/consent";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { computeOpenAiTranscriptionCost } from "@/lib/providers/pricing";
import { getActiveCohortContext } from "@/lib/auth/context";

// Per-blob byte ceiling that matches AUDIO_MAX_BASE64_BYTES once decoded
// from base64. Base64 encodes 3 bytes per 4 characters, so the raw upload
// limit is ~3/4 of the base64 limit. Keeping the same ceiling is safe and
// stricter than necessary, which is the side we want to err on.
const AUDIO_UPLOAD_MAX_BYTES = AUDIO_MAX_BASE64_BYTES;

export const POST = withApiAuth(async (request, { userId }) => {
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

  // Require speech-processing consent before sending the learner's audio to a
  // third party. This consent is optional at onboarding and can be revoked.
  if (!(await hasConsent(userId, "speech_processing"))) {
    return NextResponse.json(
      errorEnvelope("consent_required", "Transcription needs your consent to process audio. Enable speech processing in Settings."),
      { status: 403 }
    );
  }

  // Enforce caps before spending on transcription.
  await enforceCaps(userId, BILLABLE_OPERATIONS.TRANSCRIPTION);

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

  // Record usage so the monthly cap reflects transcription spend. Estimate the
  // audio duration from the upload size; opus voice is ~1.5–3 KB/s, so divide by
  // a deliberately low 2000 (≈2 KB/s) to bias duration — and thus cost — HIGH.
  // A cost-ceiling estimate, not billing-accurate.
  const estimatedSeconds = Math.max(1, Math.round(audio.size / 2000));
  const cohort = await getActiveCohortContext(userId).catch(() => ({ organisationId: null, cohortId: null }));
  await writeBillableUsage({
    userId,
    organisationId: cohort.organisationId,
    cohortId: cohort.cohortId,
    service: "openai",
    model: MODELS.openaiTranscription,
    operation: BILLABLE_OPERATIONS.TRANSCRIPTION,
    inputUnits: estimatedSeconds,
    costEstimateGbp: computeOpenAiTranscriptionCost(estimatedSeconds),
  });

  return NextResponse.json({ transcript: data.text?.trim() ?? "" });
});
