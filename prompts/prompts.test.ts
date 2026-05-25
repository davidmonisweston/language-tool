/**
 * Prompt snapshot tests — guard against silent prompt mutations.
 *
 * Each test hashes the template of a registered prompt and asserts the hash
 * matches a stored snapshot. If someone edits a template without bumping the
 * version, the hash changes and this test fails.
 *
 * To legitimately change a prompt:
 *   1. Create a new versioned file (e.g. nl-rubric-v2.ts).
 *   2. Add it to prompts/index.ts under a new key.
 *   3. Run `vitest --updateSnapshot` to capture the new hash.
 *   4. Update the adapter to reference the new version constants.
 */

import { describe, it, expect } from "vitest";
import { createHash } from "crypto";
import { promptRegistry } from "./index";

describe("prompt template stability", () => {
  for (const [key, entry] of Object.entries(promptRegistry)) {
    it(`${key} template hash is stable`, () => {
      const hash = createHash("sha256").update(entry.template).digest("hex");
      // Each snapshot stores one SHA-256 hex string; changing the template
      // without adding a new version key will break this assertion.
      expect(hash).toMatchSnapshot();
    });

    it(`${key} has required metadata fields`, () => {
      expect(entry.name).toBeTypeOf("string");
      expect(entry.version).toBeTypeOf("number");
      expect(entry.modelFamily).toBeTypeOf("string");
      expect(entry.targetLanguage).toBeTypeOf("string");
      expect(entry.template.length).toBeGreaterThan(50);
    });
  }
});
