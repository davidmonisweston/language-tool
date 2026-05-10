import { NextRequest, NextResponse } from "next/server";
import { submitPlacement } from "@/lib/logic";

export async function POST(request: NextRequest) {
  const payload = await request.json();
  const result = await submitPlacement(payload);
  return NextResponse.json(result);
}
