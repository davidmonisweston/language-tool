import { describe, it, expect } from "vitest";
import { messages } from "@/messages/en-GB";

// Walk every leaf string in the nested catalog.
function* leaves(node: unknown, path: string[] = []): Generator<[string, unknown]> {
  if (typeof node === "object" && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      yield* leaves(value, [...path, key]);
    }
  } else {
    yield [path.join("."), node];
  }
}

describe("en-GB catalog", () => {
  it("every leaf is a non-empty string", () => {
    const offenders: string[] = [];
    for (const [keyPath, value] of leaves(messages)) {
      if (typeof value !== "string" || value.length === 0) {
        offenders.push(`${keyPath} → ${JSON.stringify(value)}`);
      }
    }
    expect(offenders, `non-string or empty catalog values: ${offenders.join(", ")}`).toEqual([]);
  });

  it("dashboard.greeting is the intended Dutch greeting (product copy, not a mistranslation)", () => {
    expect(messages.dashboard.greeting.toLowerCase()).toContain("goedendag");
  });
});
