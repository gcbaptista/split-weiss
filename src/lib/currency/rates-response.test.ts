import { describe, expect, it } from "vitest";

import { type RateEntry, ratesAsOf } from "./rates-response";

const entry = (date: string, quote: string, rate: number): RateEntry => ({
  date,
  base: "EUR",
  quote,
  rate,
});

// Shape of a real response: quotes are published on different days.
const mixed: RateEntry[] = [
  entry("2026-12-03", "KPW", 140.73),
  entry("2026-12-04", "GBP", 0.83379),
  entry("2026-12-04", "USD", 1.0829),
  entry("2026-12-05", "GBP", 0.83373),
  entry("2026-12-05", "AED", 3.9758),
];

describe("ratesAsOf", () => {
  it("keeps every quote, each at its most recent rate", () => {
    expect(ratesAsOf(mixed, "latest")).toEqual({
      KPW: 140.73,
      GBP: 0.83373,
      USD: 1.0829,
      AED: 3.9758,
    });
  });

  it("ignores rates published after the requested date", () => {
    expect(ratesAsOf(mixed, "2026-12-04")).toEqual({ KPW: 140.73, GBP: 0.83379, USD: 1.0829 });
  });

  it("carries earlier rates forward to a date where a quote has none", () => {
    expect(ratesAsOf(mixed, "2026-12-05").USD).toBe(1.0829);
  });

  it("returns nothing before the first entry", () => {
    expect(ratesAsOf(mixed, "2026-12-01")).toEqual({});
  });
});
