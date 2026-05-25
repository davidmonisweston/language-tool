import { NextResponse } from "next/server";
import { getItemDetail } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";

export async function GET(_: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getItemDetail(itemId, userId));
}
