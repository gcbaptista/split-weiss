import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import { calculateLock, calculatePercentage } from "./index";

const sum = (rs: { amount: Decimal }[]) => rs.reduce((s, r) => s.plus(r.amount), new Decimal(0));

describe("calculatePercentage", () => {
  it("respects unequal percentages", () => {
    const r = calculatePercentage("100", [
      { userId: "a", percentage: "70" },
      { userId: "b", percentage: "30" },
    ]);
    expect(r.map((x) => x.amount.toFixed(2))).toEqual(["70.00", "30.00"]);
    expect(r.map((x) => x.percentage?.toString())).toEqual(["70", "30"]);
  });

  it("distributes rounding pennies so the split sums to the total", () => {
    const r = calculatePercentage("10", [
      { userId: "a", percentage: "33.33" },
      { userId: "b", percentage: "33.33" },
      { userId: "c", percentage: "33.34" },
    ]);
    expect(sum(r).toFixed(2)).toBe("10.00");
  });

  it("is deterministic", () => {
    const inputs = [
      { userId: "a", percentage: "33.33" },
      { userId: "b", percentage: "33.33" },
      { userId: "c", percentage: "33.34" },
    ];
    expect(calculatePercentage("1", inputs)).toEqual(calculatePercentage("1", inputs));
  });

  it("rejects percentages that don't add up to 100", () => {
    expect(() =>
      calculatePercentage("100", [
        { userId: "a", percentage: "10" },
        { userId: "b", percentage: "10" },
      ])
    ).toThrow(/add up to 100/);
  });

  it("rejects missing percentages (the old bug: percentages weren't sent)", () => {
    expect(() =>
      calculatePercentage("100", [{ userId: "a" }, { userId: "b", percentage: "100" }])
    ).toThrow(/filled in/);
  });

  it("rejects out-of-range percentages and empty splits", () => {
    expect(() =>
      calculatePercentage("100", [
        { userId: "a", percentage: "150" },
        { userId: "b", percentage: "-50" },
      ])
    ).toThrow();
    expect(() => calculatePercentage("100", [])).toThrow();
  });
});

describe("calculateLock", () => {
  it("keeps locked amounts and splits the rest equally", () => {
    const r = calculateLock("100", [
      { userId: "a", amount: "40", isLocked: true },
      { userId: "b", isLocked: false },
      { userId: "c", isLocked: false },
    ]);
    expect(r.find((x) => x.userId === "a")?.amount.toFixed(2)).toBe("40.00");
    expect(r.find((x) => x.userId === "b")?.amount.toFixed(2)).toBe("30.00");
    expect(sum(r).toFixed(2)).toBe("100.00");
  });

  it("sums to the total when the remainder doesn't divide evenly", () => {
    const r = calculateLock("10", [
      { userId: "a", isLocked: false },
      { userId: "b", isLocked: false },
      { userId: "c", isLocked: false },
    ]);
    expect(sum(r).toFixed(2)).toBe("10.00");
  });

  it("rejects locked amounts above the total, negatives and empty splits", () => {
    expect(() =>
      calculateLock("10", [
        { userId: "a", amount: "20", isLocked: true },
        { userId: "b", isLocked: false },
      ])
    ).toThrow(/exceed/);
    expect(() =>
      calculateLock("10", [
        { userId: "a", amount: "-5", isLocked: true },
        { userId: "b", isLocked: false },
      ])
    ).toThrow(/negative/);
    expect(() => calculateLock("10", [])).toThrow();
  });
});
