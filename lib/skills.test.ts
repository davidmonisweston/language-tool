import { describe, it, expect } from "vitest";
import { skills, SKILL_IDS } from "@/content/nl/skills";
import type { SkillCategory } from "@/lib/types";
import { scenarios, scenarioChunks } from "@/content/nl/scenarios";
import { initialState } from "@/lib/data";

describe("skills registry — structure", () => {
  it("exports a non-empty array", () => {
    expect(skills.length).toBeGreaterThanOrEqual(30);
  });

  it("every skill has a unique id", () => {
    const ids = skills.map((s) => s.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("every skill id follows the nl.<category>.<…> naming pattern", () => {
    for (const s of skills) {
      expect(s.id).toMatch(/^nl\.\w[\w.]+$/);
    }
  });

  it("every skill has a non-empty label and description", () => {
    for (const s of skills) {
      expect(s.label.trim().length).toBeGreaterThan(0);
      expect(s.description.trim().length).toBeGreaterThan(0);
    }
  });

  it("every skill has at least one example", () => {
    for (const s of skills) {
      expect(s.examples.length).toBeGreaterThan(0);
    }
  });

  it("every declared prerequisite resolves to a real skill", () => {
    for (const s of skills) {
      for (const prereq of s.prerequisites) {
        expect(SKILL_IDS.has(prereq), `Skill "${s.id}" has unknown prereq "${prereq}"`).toBe(true);
      }
    }
  });

  it("all skills have languageId 'nl'", () => {
    for (const s of skills) {
      expect(s.languageId).toBe("nl");
    }
  });

  it("all skills have version >= 1", () => {
    for (const s of skills) {
      expect(s.version).toBeGreaterThanOrEqual(1);
    }
  });

  it("SKILL_IDS set matches skills array", () => {
    expect(SKILL_IDS.size).toBe(skills.length);
    for (const s of skills) {
      expect(SKILL_IDS.has(s.id)).toBe(true);
    }
  });
});

describe("skills registry — categories", () => {
  const VALID_CATEGORIES = new Set<SkillCategory>(["grammar", "lexis", "pronunciation", "function", "register", "discourse"]);

  it("all skills have a valid category", () => {
    for (const s of skills) {
      expect(VALID_CATEGORIES.has(s.category), `Skill "${s.id}" has invalid category "${s.category}"`).toBe(true);
    }
  });

  it("includes at least one skill per required category", () => {
    const byCategory = new Set(skills.map((s) => s.category));
    for (const cat of VALID_CATEGORIES) {
      expect(byCategory.has(cat), `No skills found for category "${cat}"`).toBe(true);
    }
  });

  it("includes grammar skills across A1, A2, and B1 CEFR bands", () => {
    const grammarBands = skills.filter((s) => s.category === "grammar").map((s) => s.cefrBand);
    expect(grammarBands.some((b) => b === "A1 Review" || b === "Intro")).toBe(true);
    expect(grammarBands.some((b) => b === "A2 Consolidation")).toBe(true);
    expect(grammarBands.some((b) => b === "B1 Bridge")).toBe(true);
  });
});

describe("scenarios registry — structure", () => {
  it("exports exactly 3 scenarios", () => {
    expect(scenarios.length).toBe(3);
  });

  it("every scenario id follows nl.scenario.<name> pattern", () => {
    for (const s of scenarios) {
      expect(s.id).toMatch(/^nl\.scenario\.\w+$/);
    }
  });

  it("all scenarios have version >= 1 and languageId nl", () => {
    for (const s of scenarios) {
      expect(s.version).toBeGreaterThanOrEqual(1);
      expect(s.languageId).toBe("nl");
    }
  });

  it("each scenario has at least 3 communicative functions", () => {
    for (const s of scenarios) {
      expect(s.communicativeFunctions.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("each scenario has at least 3 required skills, all in the registry", () => {
    for (const s of scenarios) {
      expect(s.requiredSkills.length).toBeGreaterThanOrEqual(3);
      for (const sid of s.requiredSkills) {
        expect(SKILL_IDS.has(sid), `Scenario "${s.id}" references unknown skill "${sid}"`).toBe(true);
      }
    }
  });
});

describe("scenarioChunks registry — structure", () => {
  it("exports at least 15 chunks across the 3 scenarios", () => {
    expect(scenarioChunks.length).toBeGreaterThanOrEqual(15);
  });

  it("every chunk id follows nl.scenario.<name>.chunk.<slug> pattern", () => {
    for (const c of scenarioChunks) {
      expect(c.id).toMatch(/^nl\.scenario\.\w+\.chunk\.\w+$/);
    }
  });

  it("every chunk's scenarioId resolves to a real scenario", () => {
    const scenarioIds = new Set(scenarios.map((s) => s.id));
    for (const c of scenarioChunks) {
      expect(scenarioIds.has(c.scenarioId), `Chunk "${c.id}" has unknown scenarioId "${c.scenarioId}"`).toBe(true);
    }
  });

  it("every chunk's dependsOn resolves to a skill or another chunk", () => {
    const chunkIds = new Set(scenarioChunks.map((c) => c.id));
    for (const c of scenarioChunks) {
      for (const dep of c.dependsOn) {
        const valid = SKILL_IDS.has(dep) || chunkIds.has(dep);
        expect(valid, `Chunk "${c.id}" has unknown dependency "${dep}"`).toBe(true);
      }
    }
  });

  it("all chunks have a valid vocabTier (0-3)", () => {
    for (const c of scenarioChunks) {
      expect([0, 1, 2, 3]).toContain(c.vocabTier);
    }
  });

  it("all chunks have a valid type", () => {
    const VALID_TYPES = new Set(["phrase_chunk", "domain_vocab", "communicative_frame"]);
    for (const c of scenarioChunks) {
      expect(VALID_TYPES.has(c.type), `Chunk "${c.id}" has invalid type "${c.type}"`).toBe(true);
    }
  });
});

describe("initialState — skills and scenarios wired up", () => {
  it("initialState.skills matches the skills registry", () => {
    expect(initialState.skills.length).toBe(skills.length);
  });

  it("initialState.scenarios matches the scenarios registry", () => {
    expect(initialState.scenarios.length).toBe(scenarios.length);
  });

  it("initialState.scenarioChunks matches the chunks registry", () => {
    expect(initialState.scenarioChunks.length).toBe(scenarioChunks.length);
  });

  it("every scenario_attempt lesson has a scenarioId that resolves", () => {
    const scenarioIds = new Set(scenarios.map((s) => s.id));
    const scenarioLessons = initialState.lessons.filter((l) => l.lessonGenre === "scenario_attempt");
    for (const lesson of scenarioLessons) {
      expect(lesson.scenarioId, `Lesson "${lesson.id}" has no scenarioId`).toBeTruthy();
      expect(
        scenarioIds.has(lesson.scenarioId!),
        `Lesson "${lesson.id}" references unknown scenarioId "${lesson.scenarioId}"`
      ).toBe(true);
    }
  });

  it("all exercises with skillId reference a valid skill", () => {
    const skillIdSet = new Set(initialState.skills.map((s) => s.id));
    for (const ex of initialState.exercises) {
      if (ex.skillId) {
        expect(skillIdSet.has(ex.skillId), `Exercise "${ex.id}" has unknown skillId "${ex.skillId}"`).toBe(true);
      }
      for (const sid of ex.secondarySkillIds ?? []) {
        expect(skillIdSet.has(sid), `Exercise "${ex.id}" has unknown secondarySkillId "${sid}"`).toBe(true);
      }
    }
  });
});
