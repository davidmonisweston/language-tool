import { describe, it, expect } from "vitest";
import {
  formatCurrency,
  formatPercentage,
  formatDate,
  formatDuration,
} from "@/lib/i18n/format";

describe("formatCurrency", () => {
  it("formats GBP with pence", () => {
    expect(formatCurrency(1.5)).toBe("£1.50");
  });

  it("formats zero as £0.00", () => {
    expect(formatCurrency(0)).toBe("£0.00");
  });

  it("formats a larger amount", () => {
    expect(formatCurrency(4.99)).toBe("£4.99");
  });

  it("always shows two decimal places", () => {
    expect(formatCurrency(2)).toBe("£2.00");
  });

  it("formats USD when requested", () => {
    const result = formatCurrency(9.99, "USD", "en-US");
    expect(result).toContain("9.99");
    expect(result).toContain("$");
  });
});

describe("formatPercentage", () => {
  it("formats 0 as 0%", () => {
    expect(formatPercentage(0)).toBe("0%");
  });

  it("formats 1 as 100%", () => {
    expect(formatPercentage(1)).toBe("100%");
  });

  it("formats 0.75 as 75%", () => {
    expect(formatPercentage(0.75)).toBe("75%");
  });

  it("rounds to one decimal place for fractional values", () => {
    const result = formatPercentage(0.333);
    expect(result).toMatch(/33\.?3?%/);
  });

  it("does not show decimal for whole percentages", () => {
    expect(formatPercentage(0.5)).toBe("50%");
  });
});

describe("formatDate", () => {
  it("formats a Date object", () => {
    const d = new Date("2026-05-25T12:00:00Z");
    const result = formatDate(d);
    expect(result).toContain("2026");
    expect(result).toContain("May");
  });

  it("formats a date string input", () => {
    const result = formatDate("2026-01-15T00:00:00Z");
    expect(result).toContain("2026");
  });

  it("respects custom format options", () => {
    const d = new Date("2026-05-25T12:00:00Z");
    const result = formatDate(d, { year: "numeric" });
    expect(result).toBe("2026");
  });
});

describe("formatDuration", () => {
  it("formats sub-minute durations in seconds", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(59)).toBe("59s");
  });

  it("formats exactly 60 seconds as 1m", () => {
    expect(formatDuration(60)).toBe("1m");
  });

  it("formats 90 seconds as 1m 30s", () => {
    expect(formatDuration(90)).toBe("1m 30s");
  });

  it("omits seconds when they are zero", () => {
    expect(formatDuration(120)).toBe("2m");
    expect(formatDuration(300)).toBe("5m");
  });

  it("rounds fractional seconds", () => {
    expect(formatDuration(45.6)).toBe("46s");
  });
});
