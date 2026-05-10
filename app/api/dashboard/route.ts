import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/logic";

export async function GET() {
  return NextResponse.json(await getDashboard());
}
