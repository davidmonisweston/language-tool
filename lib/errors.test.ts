import { describe, it, expect } from "vitest";
import {
  errorEnvelope,
  AiUnavailableError,
  PronunciationUnclearError,
} from "@/lib/errors";
import { CapExceededError } from "@/lib/limits";
import { handleApiError } from "@/app/_lib/api";

describe("errorEnvelope", () => {
  it("always sets ok: false", () => {
    const env = errorEnvelope("unknown", "Something went wrong.");
    expect(env.ok).toBe(false);
  });

  it("passes through errorCode and learnerMessage", () => {
    const env = errorEnvelope("ai_unavailable", "Feedback unavailable.");
    expect(env.errorCode).toBe("ai_unavailable");
    expect(env.learnerMessage).toBe("Feedback unavailable.");
  });

  it("omits retryAfter when not provided", () => {
    const env = errorEnvelope("unknown", "msg");
    expect(env.retryAfter).toBeUndefined();
  });

  it("converts retryAfter Date to ISO string", () => {
    const reset = new Date("2099-01-01T00:00:00.000Z");
    const env = errorEnvelope("cap_grading_daily", "msg", reset);
    expect(env.retryAfter).toBe("2099-01-01T00:00:00.000Z");
  });
});

describe("AiUnavailableError", () => {
  it("has name AiUnavailableError", () => {
    expect(new AiUnavailableError().name).toBe("AiUnavailableError");
  });

  it("has errorCode ai_unavailable", () => {
    expect(new AiUnavailableError().errorCode).toBe("ai_unavailable");
  });

  it("learnerMessage is learner-safe (no stack trace language)", () => {
    const msg = new AiUnavailableError().learnerMessage;
    expect(msg).not.toMatch(/error|exception|stack|throw/i);
    expect(msg.length).toBeGreaterThan(10);
  });

  it("is an instance of Error", () => {
    expect(new AiUnavailableError()).toBeInstanceOf(Error);
  });
});

describe("PronunciationUnclearError", () => {
  it("has name PronunciationUnclearError", () => {
    expect(new PronunciationUnclearError().name).toBe("PronunciationUnclearError");
  });

  it("has errorCode pronunciation_unclear", () => {
    expect(new PronunciationUnclearError().errorCode).toBe("pronunciation_unclear");
  });

  it("learnerMessage mentions audio or pronunciation", () => {
    const msg = new PronunciationUnclearError().learnerMessage.toLowerCase();
    expect(msg).toMatch(/audio|pronunciation/);
  });
});

describe("handleApiError — HTTP status codes", () => {
  it("returns 429 for CapExceededError", async () => {
    const response = handleApiError(
      new CapExceededError("cap_grading_daily", "Daily limit reached.")
    );
    expect(response.status).toBe(429);
    const body = await response.json() as { ok: boolean; errorCode: string };
    expect(body.ok).toBe(false);
    expect(body.errorCode).toBe("cap_grading_daily");
  });

  it("returns 503 for AiUnavailableError", async () => {
    const response = handleApiError(new AiUnavailableError());
    expect(response.status).toBe(503);
    const body = await response.json() as { errorCode: string };
    expect(body.errorCode).toBe("ai_unavailable");
  });

  it("returns 422 for PronunciationUnclearError", async () => {
    const response = handleApiError(new PronunciationUnclearError());
    expect(response.status).toBe(422);
    const body = await response.json() as { errorCode: string };
    expect(body.errorCode).toBe("pronunciation_unclear");
  });

  it("returns 404 when error message contains 'not found'", async () => {
    const response = handleApiError(new Error("Session not found"));
    expect(response.status).toBe(404);
  });

  it("returns 500 for unknown errors", async () => {
    const response = handleApiError(new Error("some internal thing blew up"));
    expect(response.status).toBe(500);
  });

  it("never exposes internal error details to the learner", async () => {
    const response = handleApiError(new Error("db password is hunter2"));
    const body = await response.json() as { learnerMessage: string };
    expect(body.learnerMessage).not.toContain("hunter2");
    expect(body.learnerMessage).not.toContain("password");
  });
});
