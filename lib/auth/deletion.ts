// server-only
import { serviceClient } from "@/lib/supabase";

export async function requestDataDeletion(userId: string): Promise<boolean> {
  const { error } = await serviceClient()
    .from("data_deletion_requests")
    .insert({ user_id: userId, status: "requested" });
  return !error;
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
