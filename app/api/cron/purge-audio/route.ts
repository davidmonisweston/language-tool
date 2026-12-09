// A11.3: Audio retention purge cron.
// Deletes speaking_attempt audio from Supabase Storage for attempts >30 days old
// where the user has not granted research consent.
// Scheduled via vercel.json cron; protected by CRON_SECRET.

import { NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase";

const AUDIO_RETENTION_DAYS = 30;
const AUDIO_BUCKET = "audio-attempts";

type SpeakingAttemptRow = {
  id: string;
  user_id: string;
  audio_storage_path: string | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = serviceClient();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - AUDIO_RETENTION_DAYS);
  const cutoffIso = cutoff.toISOString();
  const runAt = new Date().toISOString();

  // Fetch old speaking attempts that have a storage path.
  const { data: attempts, error: fetchError } = await db
    .from("speaking_attempts")
    .select("id, user_id, audio_storage_path, created_at")
    .lt("created_at", cutoffIso)
    .not("audio_storage_path", "is", null);

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!attempts || attempts.length === 0) {
    return NextResponse.json({ deleted: 0, skipped: 0 });
  }

  const userIds = [...new Set((attempts as SpeakingAttemptRow[]).map((a) => a.user_id))];

  // Find users who have granted research consent — their audio is exempt from purge.
  const { data: researchConsents } = await db
    .from("user_consents")
    .select("user_id")
    .in("user_id", userIds)
    .eq("consent_type", "research")
    .eq("granted", true);

  const researchUserIds = new Set(
    (researchConsents ?? []).map((c: { user_id: string }) => c.user_id)
  );

  const toPurge = (attempts as SpeakingAttemptRow[]).filter(
    (a) => !researchUserIds.has(a.user_id) && a.audio_storage_path
  );

  let deleted = 0;
  let skipped = attempts.length - toPurge.length;
  const errors: string[] = [];

  for (const attempt of toPurge) {
    const path = attempt.audio_storage_path!;
    const { error: storageError } = await db.storage.from(AUDIO_BUCKET).remove([path]);

    if (storageError) {
      errors.push(`${attempt.id}: ${storageError.message}`);
      continue;
    }

    // Clear the path so we don't retry on the next run.
    await db
      .from("speaking_attempts")
      .update({ audio_storage_path: null })
      .eq("id", attempt.id);

    // Log to audit_logs.
    await db.from("audit_logs").insert({
      action: "audio_purged",
      table_name: "speaking_attempts",
      row_id: attempt.id,
      new_values: { audio_storage_path: null, purged_at: runAt },
    });

    deleted++;
  }

  return NextResponse.json({ deleted, skipped, errors: errors.length ? errors : undefined });
}
