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
    "een grote stad",
    "de nieuwe baan",
    "een goede vraag",
    "Ik mis je",
    "al je vrienden",
    "Ik ga voor twee weken naar Spanje",
    "Ik ben voor twee weken op vakantie",
    "Het boek is geschreven door Jan.",
    "Het huis is gemaakt van hout.",
    "Is een afspraak nodig?",
    "Ik weet dat hij morgen afspreekt.",
    "Ik blijf thuis omdat ik moet werken.",
    "ik heb pijn in mijn buik",
    "ik woon hier al 18 jaar",
    "ik heb gisteren een uur gefietst",
    "ik heb in het park gelopen",
    "nu ik hier woon, fiets ik elke dag",
    "toen ik jong was, woonde ik in Leeds",
    "hij is groter dan ik dacht",
    "ik wil morgen komen",
  ])("leaves correct B1 sentences alone: %s", (text) => {
    const tags = runDeterministicChecks(text, misconceptions.filter((m) => !m.context)).map((i) => i.errorTag);
    expect(tags).toEqual([]);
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
    expect(diagnoseAttempt({ ...base, text: "ik woon hier voor twee jaar", stepType: "comprehension_task", userId: "u1", priorAttempts: [] })).toEqual({ errorTags: [], focus: [] });
  });

  it("treats je/jij as a mistake only where the step asks for u", () => {
    const text = "kan jij mij helpen met dit formulier";
    const tags = (formal: boolean) => diagnoseAttempt({ ...base, text, stepType: "production", userId: "u1", priorAttempts: [], formal }).errorTags;
    expect(tags(false)).not.toContain("nl.transfer.en.jij_in_formal_context");
    expect(tags(true)).toContain("nl.transfer.en.jij_in_formal_context");
  });

  it("names each mistake in words, not by its internal tag", () => {
    const r = diagnoseAttempt({ ...base, text: "ik woon hier voor twee jaar", stepType: "production", userId: "u1", priorAttempts: [],
      skillLabels: { "nl.lexis.chunks.al_duration": "Saying how long" } });
    expect(r.focus[0].label).toBe("al … jaar for how long");
  });

  it("falls back to the skill's name for an entry without a rule name", () => {
    const entry = { ...misconceptions.find((m) => m.id === "nl.transfer.en.voor_duration")!, rule: undefined };
    const r = diagnoseAttempt({ ...base, misconceptions: [entry], text: "ik woon hier voor twee jaar", stepType: "production", userId: "u1", priorAttempts: [],
      skillLabels: { "nl.lexis.chunks.al_duration": "Saying how long" } });
    expect(r.focus[0].label).toBe("Saying how long");
  });

  it("returns the detected mistake ids to store on the attempt", () => {
    const r = diagnoseAttempt({ ...base, text: "ik woon hier voor twee jaar", stepType: "production", userId: "u1", priorAttempts: [] });
    expect(r.errorTags).toContain("nl.transfer.en.voor_duration");
    expect(r.focus[0].timesSeenBefore).toBe(0);
  });

  it("counts how often this learner made the same mistake before, ignoring other learners", () => {
    const id = "nl.transfer.en.voor_duration";
    const r = diagnoseAttempt({
      ...base, text: "ik werk hier voor drie jaar", stepType: "transfer", userId: "u1",
      priorAttempts: [prior([id]), prior([id]), prior([id], "u2"), prior([])],
    });
    expect(r.focus.find((i) => i.misconceptionId === id)?.timesSeenBefore).toBe(2);
  });

  it.each(["nl.transfer.en.voor_duration", "nl.transfer.en.hebben_motion_verb"])(
    "ranks a mistake the learner keeps making (%s) above a one-off of equal weight", (repeated) => {
      const r = diagnoseAttempt({
        ...base, text: "ik woon hier voor twee jaar en ik heb naar huis gegaan", stepType: "production", userId: "u1",
        priorAttempts: Array.from({ length: 5 }, () => prior([repeated])),
      });
      expect(r.focus[0].misconceptionId).toBe(repeated);
    });
});

describe("lesson relevance (review 2026-12-13: no lesson skill matched any library skill)", async () => {
  const { initialState } = await import("@/lib/data");
  const { lessonSkillIds } = await import("./attempt-diagnosis");
  const librarySkills = new Set(misconceptions.map((m) => m.targetSkillId));

  it("most lessons with a grammar target link to at least one library skill", () => {
    const withGrammar = initialState.lessons.filter((l) => l.grammarPatternIds.length > 0);
    const linked = withGrammar.filter((l) => lessonSkillIds(l, initialState.grammarPatterns).some((s) => librarySkills.has(s)));
    expect(linked.length / withGrammar.length).toBeGreaterThan(0.5);
  });

  it("every mapped skill is one the library can detect", () => {
    for (const p of initialState.grammarPatterns) for (const s of p.skillIds ?? []) expect(librarySkills, `${p.id}: ${s}`).toContain(s);
  });

  it("a mistake in the lesson's target grammar outranks an incidental one of equal weight", () => {
    const lesson = initialState.lessons.find((l) => l.id === "lesson-b1-identity")!;
    const r = diagnoseAttempt({
      text: "ik woon hier voor twee jaar. Gisteren ik ben naar huis gefietst",
      stepType: "production", userId: "u1", cefrBand: "B1 Bridge", misconceptions, priorAttempts: [],
      scenarioRequiredSkills: lessonSkillIds(lesson, initialState.grammarPatterns),
    });
    expect(r.focus[0].misconceptionId).toBe("nl.transfer.en.no_inversion_after_adverb");
  });
});

describe("repeat counting (review 2026-12-13: retries inflated the count)", () => {
  it("counts retries of the same step once, and the current step not at all", () => {
    const id = "nl.transfer.en.voor_duration";
    const r = diagnoseAttempt({
      text: "ik werk hier voor drie jaar", stepType: "production", userId: "u1", cefrBand: "B1 Bridge",
      misconceptions, scenarioRequiredSkills: [], sessionId: "s2", exerciseId: "ex1",
      priorAttempts: [
        { userId: "u1", errorTags: [id], sessionId: "s1", exerciseId: "ex1" },
        { userId: "u1", errorTags: [id], sessionId: "s1", exerciseId: "ex1" },
        { userId: "u1", errorTags: [id], sessionId: "s1", exerciseId: "ex2" },
        { userId: "u1", errorTags: [id], sessionId: "s2", exerciseId: "ex1" },
      ],
    });
    expect(r.focus[0].timesSeenBefore).toBe(2);
  });
});

describe("rule names on the feedback card (walk 2026-12-13: skill names were written for teachers)", () => {
  it("every library entry has a short learner-facing rule name", () => {
    for (const m of misconceptions) {
      expect(m.rule, m.id).toBeTruthy();
      expect(m.rule!.length, m.id).toBeLessThanOrEqual(45);
      expect(m.rule, m.id).not.toMatch(/fronted|inflection|construction|existential|chunk|aspect/i);
    }
  });

  it("the card names the mistake by its rule, not its skill", () => {
    const r = diagnoseAttempt({
      text: "Gisteren ik ben naar huis gefietst", stepType: "production", userId: "u1", cefrBand: "B1 Bridge",
      misconceptions, priorAttempts: [], scenarioRequiredSkills: [],
      skillLabels: { "nl.grammar.word_order.inversion": "Subject–verb inversion after fronted element" },
    });
    expect(r.focus[0].label).toBe("Verb second after a time word");
  });
});
