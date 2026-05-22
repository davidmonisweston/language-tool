"use client";

let transcriberPromise: Promise<(input: string, options?: Record<string, unknown>) => Promise<{ text: string }>> | null = null;

export async function getWhisperTranscriber() {
  if (!transcriberPromise) {
    transcriberPromise = import("@huggingface/transformers").then(async ({ pipeline, env }) => {
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      try {
        const transcriber = (await pipeline("automatic-speech-recognition", "Xenova/whisper-base", {
          dtype: "q8",
          device: "wasm"
        })) as unknown;

        return transcriber as (input: string, options?: Record<string, unknown>) => Promise<{ text: string }>;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/failed to fetch/i.test(message)) {
          throw new Error("Speech model could not load. Use Written answer or check network.");
        }
        throw error;
      }
    });
  }

  return await transcriberPromise;
}
