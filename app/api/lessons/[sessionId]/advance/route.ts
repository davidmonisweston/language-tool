import { NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";

export async function POST(_: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return NextResponse.json(await advanceLesson(sessionId));
}
