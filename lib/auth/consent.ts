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

/** Consent types a learner may grant or withdraw from Settings after onboarding. */
export const REVOCABLE_CONSENTS = ["speech_processing"] as const satisfies readonly ConsentType[];
export type RevocableConsent = (typeof REVOCABLE_CONSENTS)[number];

/** Current version of each revocable consent's wording (keep in step with onboarding). */
const CONSENT_VERSION: Record<RevocableConsent, number> = { speech_processing: 1 };

export function isRevocableConsent(value: unknown): value is RevocableConsent {
  return typeof value === "string" && (REVOCABLE_CONSENTS as readonly string[]).includes(value);
}

/**
 * Grant or withdraw one revocable consent for `userId`. Granting clears any
 * earlier revocation; withdrawing keeps the original grant time and stamps
 * revoked_at, so hasConsent() fails closed immediately. Returns false on a
 * write error so the caller can tell the learner it did not save.
 */
export async function setConsent(
  userId: string,
  type: RevocableConsent,
  granted: boolean
): Promise<boolean> {
  const now = new Date().toISOString();
  const row: Record<string, unknown> = granted
    ? { user_id: userId, consent_type: type, version: CONSENT_VERSION[type], granted: true, granted_at: now, revoked_at: null }
    : { user_id: userId, consent_type: type, version: CONSENT_VERSION[type], granted: false, revoked_at: now };
  try {
    const db = serviceClient();
    const { error } = await db
      .from("user_consents")
      .upsert(row, { onConflict: "user_id,consent_type" });
    if (error) return false;
    // Compliance trail for the change. Best-effort: the consent row is the record of truth.
    await db.from("audit_logs").insert({
      actor_id: userId,
      actor_role: "learner",
      action: granted ? "consent_granted" : "consent_revoked",
      table_name: "user_consents",
      new_values: { consent_type: type, granted, at: now },
    });
    return true;
  } catch {
    return false;
  }
}
