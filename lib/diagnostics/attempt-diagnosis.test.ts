import { describe, it, expect } from "vitest";
import { diagnoseAttempt, DIAGNOSED_STEP_TYPES } from "./attempt-diagnosis";
import { runDeterministicChecks } from "./deterministic";
import { misconceptions } from "@/content/nl/misconceptions";

const prior = (errorTags: string[], userId = "u1") => ({ userId, errorTags });

describe("mistake library", () => {
  it("every pattern matches each of its own examples", () => {
    for (const m of misconceptions) {
      for (const ex of m.examples) {
        const ids = runDeterministicChecks(ex, [m]).map((i) => i.misconceptionId);
        expect(ids, `${m.id} should match "${ex}"`).toContain(m.id);
      }
    }
  });

  it.each([
    ["ik woon hier al 18 jaren", "plural_after_number"],
    ["ik ging naar universiteit in Leiden", "missing_article_institution"],
    ["in 2019 woonde ik naar Utrecht", "woonde_for_move"],
    ["ik heb naar Nederland gegaan voor mijn werk", "hebben_motion_verb"],
    ["ik heb gisteren naar mijn werk gefietst", "hebben_motion_verb"],
    ["Volgend jaar ik wil verhuizen", "no_inversion_after_adverb"],
    ["Eerst ik moet B2 halen", "no_inversion_after_adverb"],
    ["In 2019 ik ben verhuisd", "no_inversion_after_adverb"],
  ])("detects a B1 gap: %s", (text, tag) => {
    expect(runDeterministicChecks(text, misconceptions).map((i) => i.errorTag)).toContain(tag);
  });

  it.each([
    "ik woon hier al 18 jaar",
    "ik ging naar de universiteit",
    "ik ben naar Utrecht verhuisd",
    "ik werk al jaren in Utrecht",
    "ik studeer aan de universiteit",
    "ik bel je later op",
    "het is fijn dat we afspreken",
    "ik blijf thuis omdat ik moe ben",
    "omdat hij morgen komt",
    "want ik ga morgen",
    "want hij komt niet",
    "ik heb gisteren hard gewerkt",
    "het museum is in 1885 geopend",
    "ik heb hem opgebeld",
    "ze heeft het uitgelegd",
    "Er is een probleem met de verwarming",
    "Dit is een goed idee",
    "Kunt u mij de informatie sturen?",
    "ik moet naar huis gaan",
    "ik heb gisteren een uur gefietst",
    "ik heb in het park gelopen",
    "nu ik hier woon, fiets ik elke dag",
    "toen ik jong was, woonde ik in Leeds",
    "hij is groter dan ik dacht",
    "ik wil morgen komen",
  ])("leaves correct B1 sentences alone: %s", (text) => {
    const tags = runDeterministicChecks(text, misconceptions).map((i) => i.errorTag);
    expect(tags.filter((t) => ["plural_after_number", "missing_article_institution", "woonde_for_move", "separable_verb_not_split", "omdat_main_clause_order", "want_verb_final", "wrong_participle_prefix", "er_omission_existential", "can_you_for_polite_request", "modal_infinitive_wrong_position", "hebben_motion_verb", "no_inversion_after_adverb"].includes(t))).toEqual([]);
  });
});

describe("mistake library against the lessons", () => {
  it("flags no model answer in any lesson", async () => {
    const { initialState } = await import("@/lib/data");
    const answers = initialState.exercises.flatMap((e) => [...(e.expectedOutputs ?? []), e.exampleAnswer ?? ""])
      .filter((a) => a.split(" ").length > 2);
    const flagged = answers.flatMap((a) =>
      runDeterministicChecks(a, misconceptions.filter((m) => !m.context)).map((i) => `${i.errorTag}: ${a}`));
    expect(flagged).toEqual([]);
  });
});

describe("diagnoseAttempt", () => {
  const base = { cefrBand: "B1 Bridge", misconceptions, scenarioRequiredSkills: [] as string[] };

  it("diagnoses free writing steps only", () => {
    expect(DIAGNOSED_STEP_TYPES).toEqual(expect.arrayContaining(["production", "transfer"]));
    expect(diagnoseAttempt({ ...base, text: "ik woon hier al 18 jaren", stepType: "comprehension_task", userId: "u1", priorAttempts: [] })).toEqual({ errorTags: [], focus: [] });
  });

  it("treats je/jij as a mistake only where the step asks for u", () => {
    const text = "kan jij mij helpen met dit formulier";
    const tags = (formal: boolean) => diagnoseAttempt({ ...base, text, stepType: "production", userId: "u1", priorAttempts: [], formal }).errorTags;
    expect(tags(false)).not.toContain("nl.transfer.en.jij_in_formal_context");
    expect(tags(true)).toContain("nl.transfer.en.jij_in_formal_context");
  });

  it("names each mistake in words, not by its internal tag", () => {
    const r = diagnoseAttempt({ ...base, text: "ik woon hier al 18 jaren", stepType: "production", userId: "u1", priorAttempts: [],
      skillLabels: { "nl.function.express_duration": "Saying how long" } });
    expect(r.focus[0].label).toBe("Saying how long");
  });

  it("returns the detected mistake ids to store on the attempt", () => {
    const r = diagnoseAttempt({ ...base, text: "ik woon hier al 18 jaren", stepType: "production", userId: "u1", priorAttempts: [] });
    expect(r.errorTags).toContain("nl.transfer.en.plural_after_number");
    expect(r.focus[0].timesSeenBefore).toBe(0);
  });

  it("counts how often this learner made the same mistake before, ignoring other learners", () => {
    const id = "nl.transfer.en.plural_after_number";
    const r = diagnoseAttempt({
      ...base, text: "al 3 jaren", stepType: "transfer", userId: "u1",
      priorAttempts: [prior([id]), prior([id]), prior([id], "u2"), prior([])],
    });
    expect(r.focus.find((i) => i.misconceptionId === id)?.timesSeenBefore).toBe(2);
  });

  it("ranks a mistake the learner keeps making above a one-off of equal weight", () => {
    const a = "nl.transfer.en.plural_after_number";
    const r = diagnoseAttempt({
      ...base, text: "ik ging naar universiteit, al 3 jaren", stepType: "production", userId: "u1",
      priorAttempts: Array.from({ length: 5 }, () => prior([a])),
    });
    expect(r.focus[0].misconceptionId).toBe(a);
  });
});
