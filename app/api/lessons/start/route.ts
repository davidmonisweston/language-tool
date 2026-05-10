import { NextResponse } from "next/server";
import { startLesson } from "@/lib/logic";

export async function POST() {
  return NextResponse.json(await startLesson());
}
