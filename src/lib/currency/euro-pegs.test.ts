import { describe, expect, it } from "vitest";

import { convert } from "./converter";
import { withEuroPegs } from "./euro-pegs";

describe("withEuroPegs", () => {
  it("adds BGN from the fixed EUR rate when the API omits it", () => {
    expect(withEuroPegs("EUR", { USD: 1.1 }).BGN).toBeCloseTo(1.95583);
    // 1 USD = 0.9 EUR = 0.9 × 1.95583 BGN
    expect(withEuroPegs("USD", { EUR: 0.9 }).BGN).toBeCloseTo(1.760247);
  });

  it("keeps a quoted rate and leaves rates without EUR alone", () => {
    expect(withEuroPegs("EUR", { BGN: 1.9545 }).BGN).toBe(1.9545);
    expect(withEuroPegs("USD", { GBP: 0.8 })).toEqual({ GBP: 0.8 });
  });

  it("converts BGN to EUR at the peg", () => {
    const rates = { base: "EUR", date: "2026-03-01", rates: withEuroPegs("EUR", {}) };
    expect(convert("195.583", "BGN", "EUR", rates).toFixed(2)).toBe("100.00");
  });
});
