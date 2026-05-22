import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "OPENAI_API_KEY not configured" }, { status: 502 });
  }

  const formData = await request.formData();
  const audio = formData.get("audio");
  if (!audio || !(audio instanceof Blob)) {
    return NextResponse.json({ error: "Missing audio field" }, { status: 400 });
  }

  const outgoing = new FormData();
  outgoing.append("file", audio, "audio.webm");
  outgoing.append("model", "gpt-4o-transcribe");
  outgoing.append("language", "nl");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: outgoing,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    return NextResponse.json({ error: `OpenAI ${res.status}: ${err.slice(0, 200)}` }, { status: 502 });
  }

  const data = await res.json() as { text?: string };
  return NextResponse.json({ transcript: data.text?.trim() ?? "" });
}
