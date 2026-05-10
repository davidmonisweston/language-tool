import { NextResponse } from "next/server";
import { getItemDetail } from "@/lib/logic";

export async function GET(_: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  return NextResponse.json(await getItemDetail(itemId));
}
