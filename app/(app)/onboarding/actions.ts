"use server";

import { writeUserConsents, type ConsentRow } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { emit } from "@/lib/analytics/events";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sendWelcomeEmail } from "@/lib/email/send";
import { resolveReferralCode, writeAttribution } from "@/lib/partners";

const CONSENT_VERSIONS: Record<ConsentRow["type"], number> = {
  terms: 1,
  privacy: 1,
  ai_processing: 1,
  speech_processing: 1,
  marketing: 1,
  research: 1,
};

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

  const consents: ConsentRow[] = [
    { type: "terms", version: CONSENT_VERSIONS.terms, granted: termsGranted },
    { type: "privacy", version: CONSENT_VERSIONS.privacy, granted: privacyGranted },
    { type: "ai_processing", version: CONSENT_VERSIONS.ai_processing, granted: aiProcessingGranted },
    { type: "speech_processing", version: CONSENT_VERSIONS.speech_processing, granted: formData.get("speech_processing") === "on" },
    { type: "marketing", version: CONSENT_VERSIONS.marketing, granted: formData.get("marketing") === "on" },
    { type: "research", version: CONSENT_VERSIONS.research, granted: formData.get("research") === "on" },
  ];

  await writeUserConsents(userId, consents);
  await emit("onboarding_complete", { userId }, {
    consented: consents.filter(c => c.granted).map(c => c.type),
  });

  // Process referral attribution from cookies set by middleware.
  const cookieStore = await cookies();
  const refCode = cookieStore.get("_dpl_ref")?.value ?? null;
  const landingRaw = cookieStore.get("_dpl_landing")?.value ?? null;

  let landingPage: string | null = null;
  if (landingRaw) {
    try {
      const parsed = JSON.parse(landingRaw) as { type: string; slug: string };
      landingPage = `/${parsed.type === "cohort" ? "c" : "o"}/${parsed.slug}`;
    } catch {}
  }

  if (refCode) {
    const resolved = await resolveReferralCode(refCode).catch(() => null);
    await writeAttribution({
      userId,
      referralCodeId: resolved?.referralCodeId ?? null,
      organisationId: resolved?.organisationId ?? null,
      cohortId: resolved?.cohortId ?? null,
      landingPage,
    }).catch(() => {});
  } else if (landingPage) {
    await writeAttribution({ userId, landingPage }).catch(() => {});
  }

  cookieStore.delete("_dpl_ref");
  cookieStore.delete("_dpl_landing");

  // Fire-and-forget welcome email — must complete before redirect() throws.
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.email) {
    await sendWelcomeEmail({ userEmail: user.email });
  }

  redirect("/dashboard");
}
