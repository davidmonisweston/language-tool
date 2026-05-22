import { NextRequest, NextResponse } from "next/server";
import { readState } from "@/lib/store";
import { getConversationTargetPhrases } from "@/lib/conversation-targets";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const REALTIME_MODEL = process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2";

export async function POST(request: NextRequest) {
  if (!OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY not configured" }, { status: 500 });
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    const { exerciseId, sdpOffer } = contentType.includes("application/json")
      ? await request.json() as { exerciseId: string; sdpOffer: string }
      : { exerciseId: request.nextUrl.searchParams.get("exerciseId") ?? "", sdpOffer: await request.text() };

    const state = await readState();
    const exercise = state.exercises.find(e => e.id === exerciseId);
    if (!exercise?.conversationConfig) {
      return NextResponse.json({ error: "Exercise not found or has no conversation config" }, { status: 404 });
    }
    const lesson = state.lessons.find(l => l.id === exercise.lessonId);
    const targetVocabulary = getConversationTargetPhrases(lesson?.itemIds ?? exercise.targetItemIds);

    // Build known vocabulary from completed lessons + current lesson
    const user = state.users[0];
    const completedLessonIds = new Set(
      state.lessonSessions
        .filter(s => s.userId === user?.id && s.state === "completed")
        .map(s => s.lessonId)
    );
    const knownLessonIds = new Set([...completedLessonIds, exercise.lessonId]);
    const knownItemIdSet = new Set(
      state.lessons
        .filter(l => knownLessonIds.has(l.id))
        .flatMap(l => l.itemIds)
    );
    const knownLemmas = state.languageItems
      .filter(item => knownItemIdSet.has(item.id))
      .map(item => item.lemma)
      .filter(Boolean)
      .slice(0, 250);

    const { scenario, turns, targetGrammarNote } = exercise.conversationConfig;

    const instructions = [
      "You are a friendly Dutch native speaker having a short conversation with a Dutch language learner.",
      "Speak ONLY in Dutch. Keep language simple (A1–A2 level). One or two short sentences per turn.",
      `Scenario: ${scenario}`,
      `This exercise has exactly ${turns} learner turns. After the learner has spoken ${turns} times, give one brief natural closing remark that fits the scenario and your role — stay in character, do NOT break into teacher or tutor mode, do NOT praise their language or grammar. Then stop speaking.`,
      targetVocabulary.length ? `Target vocabulary to encourage: ${targetVocabulary.join(", ")}.` : "",
      targetVocabulary.length ? "Try to nudge the learner to use one or two of those words naturally when relevant." : "",
      targetGrammarNote ? `Grammar to listen for: ${targetGrammarNote}` : "",
      knownLemmas.length ? `Vocabulary constraint: This learner knows the following Dutch words: ${knownLemmas.join(", ")}. Use these words whenever possible. You may use 1–2 unfamiliar content words per turn if they arise naturally, but aim for at least 95% of your content vocabulary to come from this list.` : "",
    ].filter(Boolean).join("\n");

    const sessionConfig = {
      type: "realtime",
      model: REALTIME_MODEL,
      instructions,
      output_modalities: ["audio"],
      audio: {
        input: {
          format: { type: "audio/pcm", rate: 24000 },
          transcription: { model: "gpt-4o-transcribe", language: "nl" },
          turn_detection: {
            type: "server_vad",
            threshold: 0.6,
            silence_duration_ms: 2000,
            prefix_padding_ms: 500,
            create_response: true,
            interrupt_response: false,
          },
        },
        output: {
          format: { type: "audio/pcm", rate: 24000 },
          voice: "coral",
        },
      },
    };

    // Create a GA Realtime WebRTC call and let OpenAI return the SDP answer.
    const formData = new FormData();
    formData.set("sdp", sdpOffer);
    formData.set("session", JSON.stringify(sessionConfig));

    const sdpRes = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
      },
      body: formData,
    });

    if (!sdpRes.ok) {
      const err = await sdpRes.text().catch(() => "");
      return NextResponse.json({ error: `OpenAI SDP ${sdpRes.status}: ${err.slice(0, 300)}` }, { status: 502 });
    }

    const sdpAnswer = await sdpRes.text();

    return NextResponse.json({
      sdpAnswer,
      sessionConfig,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Session setup failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
