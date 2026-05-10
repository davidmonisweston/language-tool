import { NextResponse } from "next/server";
import { getProgressMap } from "@/lib/logic";

export async function GET() {
  return NextResponse.json(await getProgressMap());
}
