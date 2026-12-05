import { describe, expect, it } from "vitest";

import type { ExchangeRates } from "@/types/currency";

import { convert, convertToGroup, MissingRateError, rateCoverage } from "./converter";

const day = new Date("2026-12-03T00:00:00Z");
const ratesByDate = new Map<string, ExchangeRates>([
  ["2026-12-03", { base: "EUR", date: "2026-12-03", rates: { USD: 1.08 } }],
  ["latest", { base: "EUR", date: "latest", rates: { USD: 1.1, GBP: 0.8 } }],
]);

describe("convert", () => {
  it("throws instead of converting 1:1 when a rate is missing", () => {
    expect(() => convert("10", "GBP", "EUR", { base: "EUR", date: "x", rates: {} })).toThrow(
      MissingRateError
    );
  });
});

describe("convertToGroup", () => {
  it("uses the rate of the item's own day", () => {
    expect(convertToGroup("10.80", "USD", day, "EUR", ratesByDate)?.toFixed(2)).toBe("10.00");
  });

  it("falls back to the latest rate for a currency missing from that day", () => {
    expect(convertToGroup("8", "GBP", day, "EUR", ratesByDate)?.toFixed(2)).toBe("10.00");
  });

  it("returns undefined when no rate exists", () => {
    expect(convertToGroup("8", "JPY", day, "EUR", ratesByDate)).toBeUndefined();
  });

  it("needs no rate for the group currency", () => {
    expect(convertToGroup("5", "EUR", day, "EUR", new Map())?.toFixed(2)).toBe("5.00");
  });
});

describe("rateCoverage", () => {
  it("separates exact, approximate and missing rates", () => {
    expect(rateCoverage([{ date: day, currency: "USD" }], "EUR", ratesByDate)).toEqual({
      isApproximate: false,
      missing: [],
    });
    expect(rateCoverage([{ date: day, currency: "GBP" }], "EUR", ratesByDate)).toEqual({
      isApproximate: true,
      missing: [],
    });
    expect(
      rateCoverage(
        [
          { date: day, currency: "JPY" },
          { date: day, currency: "JPY" },
        ],
        "EUR",
        ratesByDate
      )
    ).toEqual({ isApproximate: false, missing: [{ currency: "JPY", date: "2026-12-03" }] });
  });
});
