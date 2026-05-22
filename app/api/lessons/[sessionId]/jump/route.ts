import { NextRequest, NextResponse } from "next/server";
import { jumpToStep } from "@/lib/logic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { targetIndex } = await request.json();
    const { sessionId } = await params;
    if (typeof targetIndex !== "number" || !Number.isInteger(targetIndex) || targetIndex < 0) {
      return NextResponse.json({ error: "Invalid target index" }, { status: 400 });
    }
    return NextResponse.json(await jumpToStep(sessionId, targetIndex));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not jump to that step.";
    const status = message.includes("not found") || message.includes("not allowed") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
