import { NextResponse } from "next/server";
import { getProgressMap } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";

export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getProgressMap(userId));
}
