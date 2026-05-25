import { describe, it, expect } from "vitest";
import { t } from "@/lib/i18n/t";
import { messages } from "@/messages/en-GB";
import type { MessageKey } from "@/messages/en-GB";

describe("t(key) — message lookup", () => {
  it("returns the correct string for nav.home", () => {
    expect(t("nav.home")).toBe("Home");
  });

  it("returns the correct string for auth.signIn.emailLabel", () => {
    expect(t("auth.signIn.emailLabel")).toBe("Email address");
  });

  it("returns a non-empty string for every key in the catalog", () => {
    const keys = Object.keys(messages) as MessageKey[];
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const value = t(key);
      expect(typeof value).toBe("string");
      expect(value.length).toBeGreaterThan(0);
    }
  });

  it("auth.signIn.emailSent mentions checking email", () => {
    expect(t("auth.signIn.emailSent").toLowerCase()).toContain("email");
  });

  it("dashboard.greeting returns a greeting string", () => {
    expect(t("dashboard.greeting").toLowerCase()).toContain("goedendag");
  });
});
