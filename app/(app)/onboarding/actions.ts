"use server";

import { serviceClient } from "@/lib/supabase";
import { getCurrentUserId } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export type ConsentSelections = {
  terms: boolean;
  privacy: boolean;
  aiProcessing: boolean;
  speechProcessing: boolean;
  marketing: boolean;
  research: boolean;
};

const CONSENT_VERSIONS = {
  terms: 1,
  privacy: 1,
  ai_processing: 1,
  speech_processing: 1,
  marketing: 1,
  research: 1,
} as const;

export async function recordConsents(
  _: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated." };

  const termsGranted = formData.get("terms") === "on";
  const privacyGranted = formData.get("privacy") === "on";
  const aiProcessingGranted = formData.get("ai_processing") === "on";

  if (!termsGranted || !privacyGranted || !aiProcessingGranted) {
    return { error: "Please accept the required terms to continue." };
  }

  const selections: Array<{ type: keyof typeof CONSENT_VERSIONS; granted: boolean }> = [
    { type: "terms", granted: termsGranted },
    { type: "privacy", granted: privacyGranted },
    { type: "ai_processing", granted: aiProcessingGranted },
    { type: "speech_processing", granted: formData.get("speech_processing") === "on" },
    { type: "marketing", granted: formData.get("marketing") === "on" },
    { type: "research", granted: formData.get("research") === "on" },
  ];

  const db = serviceClient();
  const now = new Date().toISOString();

  await db.from("user_consents").upsert(
    selections.map((s) => ({
      user_id: userId,
      consent_type: s.type,
      version: CONSENT_VERSIONS[s.type],
      granted: s.granted,
      granted_at: now,
    })),
    { onConflict: "user_id,consent_type" }
  );

  redirect("/dashboard");
}
