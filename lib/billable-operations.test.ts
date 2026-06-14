/**
 * Regression tests for the billable-operation primitive.
 *
 * The constants in BILLABLE_OPERATIONS must match exactly the literal
 * strings that getUserDailyUsage (in lib/store.ts) filters on. A previous
 * incident: lib/providers/grading.ts wrote `operation: "grading"` while
 * lib/store.ts counted `"rubric_grading"` — the daily cap silently never
 * fired. These tests pin every operation string so a future divergence is
 * caught by CI.
 */

import { describe, it, expect } from "vitest";
import { BILLABLE_OPERATIONS, type BillableOperation } from "@/lib/billable-operations";

describe("BILLABLE_OPERATIONS — wire format", () => {
  it("rubric_grading is the string getUserDailyUsage counts", () => {
    expect(BILLABLE_OPERATIONS.RUBRIC_GRADING).toBe("rubric_grading");
  });

  it("conversation_grading is the string getUserDailyUsage counts", () => {
    expect(BILLABLE_OPERATIONS.CONVERSATION_GRADING).toBe("conversation_grading");
  });

  it("pronunciation is the string getUserDailyUsage counts", () => {
    expect(BILLABLE_OPERATIONS.PRONUNCIATION).toBe("pronunciation");
  });

  it("feedback_explain is the string for feedback explanations", () => {
    expect(BILLABLE_OPERATIONS.FEEDBACK_EXPLAIN).toBe("feedback_explain");
  });

  it("tts is the string for synthesized-speech billing rows", () => {
    expect(BILLABLE_OPERATIONS.TTS).toBe("tts");
  });

  it("conversation_turn is the string for audio-turn billing rows", () => {
    expect(BILLABLE_OPERATIONS.CONVERSATION_TURN).toBe("conversation_turn");
  });

  it("conversation_realtime_session is the string for WebRTC session billing rows", () => {
    expect(BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION).toBe("conversation_realtime_session");
  });

  it("sense_check / sense_check_scenario are the strings for the admin sense-check scripts", () => {
    expect(BILLABLE_OPERATIONS.SENSE_CHECK).toBe("sense_check");
    expect(BILLABLE_OPERATIONS.SENSE_CHECK_SCENARIO).toBe("sense_check_scenario");
  });
});

describe("BillableOperation type", () => {
  it("admits every constant value", () => {
    const allowed: BillableOperation[] = [
      BILLABLE_OPERATIONS.RUBRIC_GRADING,
      BILLABLE_OPERATIONS.CONVERSATION_GRADING,
      BILLABLE_OPERATIONS.CONVERSATION_TURN,
      BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION,
      BILLABLE_OPERATIONS.PRONUNCIATION,
      BILLABLE_OPERATIONS.FEEDBACK_EXPLAIN,
      BILLABLE_OPERATIONS.TTS,
    ];
    expect(allowed).toHaveLength(7);
  });
});
