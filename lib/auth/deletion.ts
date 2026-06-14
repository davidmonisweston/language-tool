// server-only
import { serviceClient } from "@/lib/supabase";

export async function requestDataDeletion(userId: string): Promise<boolean> {
  const { error } = await serviceClient()
    .from("data_deletion_requests")
    .insert({ user_id: userId, status: "requested" });
  return !error;
}

/**
 * GDPR "delete my account": irreversibly erase the user and ALL their data.
 * Storage is not FK-cascaded, so purge audio first; then deleting the auth user
 * cascades through profiles to every learner table (lesson_attempts,
 * step_attempts, speaking_attempts, pronunciation_assessments, conversation_*,
 * billable_usage, user_consents, learner_language_profiles, user_vocab_cards,
 * data_deletion_requests, ...). Throws if the auth delete fails (fail loud — a
 * silent partial erase would leave orphaned PII). Bucket name mirrors the
 * audio-retention cron (app/api/cron/purge-audio).
 */
export async function eraseUserAccount(userId: string): Promise<void> {
  const db = serviceClient();

  // Compliance audit record that survives the cascade (audit_logs has no user FK).
  await db.from("audit_logs").insert({
    action: "account_deleted",
    table_name: "profiles",
    row_id: userId,
    new_values: { deleted_at: new Date().toISOString() },
  });

  // Purge stored audio (Supabase Storage is not deleted by the FK cascade).
  const { data: attempts } = await db
    .from("speaking_attempts")
    .select("audio_storage_path")
    .eq("user_id", userId)
    .not("audio_storage_path", "is", null);
  const paths = (attempts ?? [])
    .map((a: { audio_storage_path: string | null }) => a.audio_storage_path)
    .filter((p): p is string => Boolean(p));
  if (paths.length > 0) await db.storage.from("audio-attempts").remove(paths);

  // Hard-delete the auth user → cascades through profiles to every learner table.
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Failed to erase account: ${error.message}`);
}

export async function getActiveDeletionRequest(
  userId: string
): Promise<{ id: string; status: string; requested_at: string } | null> {
  const { data, error } = await serviceClient()
    .from("data_deletion_requests")
    .select("id, status, requested_at")
    .eq("user_id", userId)
    .in("status", ["requested", "processing"])
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as { id: string; status: string; requested_at: string };
}
