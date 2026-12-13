import { describe, it, expect } from "vitest";
import { revisionGuidance } from "@/lib/revision-guidance";

const base = { modelAnswer: "ik", explanation: "", hint: "" };

describe("revisionGuidance — what the revision step shows (B1 walk 2026-12-13)", () => {
  it("lists the corrections from the previous answer", () => {
    const g = revisionGuidance({ ...base, annotatedAnswer: { original: "maar nu ik werk", spans: [
      { text: "maar nu ik werk", status: "issue", suggestion: "maar nu werk ik" },
      { text: " als ontwikkelaar.", status: "ok" },
    ] } });
    expect(g.corrections).toEqual([{ said: "maar nu ik werk", better: "maar nu werk ik" }]);
  });
  it("never shows a one-word fragment of the answer key as a 'model' ('Model: ik')", () => {
    expect(revisionGuidance(base).model).toBeUndefined();
  });
  it("shows a real model answer", () => {
    expect(revisionGuidance({ ...base, modelAnswer: "Eerst woonde ik in Londen, maar nu woon ik in Utrecht." }).model).toMatch(/maar nu woon ik/);
  });
  it("ignores the placeholder text for a missing model", () => {
    expect(revisionGuidance({ ...base, modelAnswer: "Model answer unavailable." }).model).toBeUndefined();
  });
});
