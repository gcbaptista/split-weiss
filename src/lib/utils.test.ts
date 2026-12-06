import { describe, expect, it } from "vitest";

import { formatCurrency } from "./utils";

describe("formatCurrency", () => {
  it("rounds half-up on the decimal value, not its float approximation", () => {
    // 1.005 is 1.00499999… as a float, which Intl alone would round down.
    expect(formatCurrency("1.005", "EUR", "en")).toBe("€1.01");
    expect(formatCurrency("90.6", "EUR", "en")).toBe("€90.60");
  });

  it("formats in the given language", () => {
    expect(formatCurrency("1234.5", "EUR", "pt")).toBe("1234,50\u00a0€");
    expect(formatCurrency("1234.5", "EUR", "de")).toBe("1.234,50\u00a0€");
  });

  it("falls back for input that isn't a number", () => {
    expect(formatCurrency("abc", "EUR", "en")).toBe("0.00 EUR");
    expect(formatCurrency(Number.NaN, "EUR", "en")).toBe("0.00 EUR");
  });
});
