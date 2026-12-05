import { describe, expect, it } from "vitest";

import { formatCurrency } from "./utils";

describe("formatCurrency", () => {
  it("rounds half-up on the decimal value, not its float approximation", () => {
    // 1.005 is 1.00499999… as a float, which Intl alone would round down.
    expect(formatCurrency("1.005", "EUR")).toBe("€1.01");
    expect(formatCurrency("90.6", "EUR")).toBe("€90.60");
  });

  it("falls back for input that isn't a number", () => {
    expect(formatCurrency("abc", "EUR")).toBe("0.00 EUR");
    expect(formatCurrency(Number.NaN, "EUR")).toBe("0.00 EUR");
  });
});
