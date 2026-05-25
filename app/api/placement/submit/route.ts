import { NextRequest, NextResponse } from "next/server";
import { submitPlacement } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const payload = await request.json();
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = await submitPlacement(userId, payload);
  return NextResponse.json(result);
}
