"use client";

let transcriberPromise: Promise<(input: string, options?: Record<string, unknown>) => Promise<{ text: string }>> | null = null;

export async function getWhisperTranscriber() {
  if (!transcriberPromise) {
    transcriberPromise = import("@huggingface/transformers").then(async ({ pipeline, env }) => {
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      const device = "gpu" in navigator ? "webgpu" : "wasm";
      const transcriber = (await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
        dtype: "q8",
        device
      })) as unknown;

      return transcriber as (input: string, options?: Record<string, unknown>) => Promise<{ text: string }>;
    });
  }

  return await transcriberPromise;
}
