import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import { calculateBalances } from "./calculator";
import { simplifyDebts } from "./simplifier";

const day = new Date("2026-11-30T00:00:00Z");
const rates = new Map([["2026-11-30", { base: "EUR", date: "2026-11-30", rates: { USD: 1.25 } }]]);

describe("calculateBalances + simplifyDebts", () => {
  it("nets expenses and settlements, converting to the group currency", () => {
    const balances = calculateBalances(
      [
        {
          date: day,
          currency: "USD",
          amount: "50",
          payerId: "a",
          splits: [
            { userId: "a", amount: "25" },
            { userId: "b", amount: "25" },
          ],
        },
      ],
      [],
      "EUR",
      rates
    );
    // 25 USD at 1.25 USD/EUR = 20 EUR owed by b to a
    expect(balances.get("a")?.netAmount.toFixed(2)).toBe("20.00");
    expect(balances.get("b")?.netAmount.toFixed(2)).toBe("-20.00");

    const debts = simplifyDebts(balances);
    expect(debts).toHaveLength(1);
    expect(debts[0]).toMatchObject({ fromUserId: "b", toUserId: "a" });
    expect(debts[0]!.amount.toFixed(2)).toBe("20.00");
  });

  it("a settlement clears the debt", () => {
    const balances = calculateBalances(
      [
        {
          date: day,
          currency: "EUR",
          amount: "10",
          payerId: "a",
          splits: [{ userId: "b", amount: "10" }],
        },
      ],
      [{ date: day, currency: "EUR", amount: "10", fromUserId: "b", toUserId: "a" }],
      "EUR",
      rates
    );
    expect(simplifyDebts(balances)).toEqual([]);
    expect(balances.get("a")?.netAmount.equals(new Decimal(0))).toBe(true);
  });
});

describe("hasAllRates", () => {
  it("flags a currency with no rate instead of letting it convert 1:1", async () => {
    const { hasAllRates } = await import("@/lib/currency/converter");
    expect(hasAllRates([{ date: day, currency: "USD" }], "EUR", rates)).toBe(true);
    expect(hasAllRates([{ date: day, currency: "EUR" }], "EUR", new Map())).toBe(true);
    expect(hasAllRates([{ date: day, currency: "RUB" }], "EUR", rates)).toBe(false);
  });
});
