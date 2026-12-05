import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import { evenPercentages, redistributePercentages, spreadEvenly } from "./percentage-inputs";

const row = (percentage: string, isLocked = false, isIncluded = true) => ({
  percentage,
  isLocked,
  isIncluded,
});

describe("spreadEvenly", () => {
  it("rounds down and gives the remainder to the last part", () => {
    expect(spreadEvenly(new Decimal(100), 3).map(String)).toEqual(["33.33", "33.33", "33.34"]);
    expect(spreadEvenly(new Decimal(100), 0)).toEqual([]);
  });
});

describe("redistributePercentages", () => {
  it("shares what the locked rows leave among the unlocked included ones", () => {
    const rows = redistributePercentages([
      row("50", true),
      row(""),
      row(""),
      row("", false, false),
    ]);
    expect(rows.map((r) => r.percentage)).toEqual(["50", "25", "25", ""]);
  });

  it("treats a partial entry as 0 and never goes below 0", () => {
    expect(redistributePercentages([row("1.", true), row("")]).map((r) => r.percentage)).toEqual([
      "1.",
      "99",
    ]);
    expect(redistributePercentages([row("120", true), row("")]).map((r) => r.percentage)).toEqual([
      "120",
      "0",
    ]);
  });
});

describe("evenPercentages", () => {
  it("splits 100 evenly among included rows and unlocks everyone", () => {
    const rows = evenPercentages([row("70", true), row("30"), row("5", false, false)]);
    expect(rows).toEqual([row("50"), row("50"), row("", false, false)]);
  });
});
