// server-only
import { serviceClient } from "@/lib/supabase";

export type ConsentType =
  | "terms"
  | "privacy"
  | "ai_processing"
  | "speech_processing"
  | "marketing"
  | "research";

/**
 * True only if the user CURRENTLY grants this consent — i.e. a row exists that
 * is granted and not revoked. user_consents has unique(user_id, consent_type),
 * so there is at most one row per type. Honors revoked_at (a later withdrawal).
 */
export async function hasConsent(userId: string, type: ConsentType): Promise<boolean> {
  const { data } = await serviceClient()
    .from("user_consents")
    .select("granted, revoked_at")
    .eq("user_id", userId)
    .eq("consent_type", type)
    .maybeSingle();
  return Boolean(data?.granted && !data.revoked_at);
}
