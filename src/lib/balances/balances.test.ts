import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type { ExchangeRates } from "@/types/currency";

import { calculateBalances } from "./calculator";
import { simplifyDebts } from "./simplifier";

const day = new Date("2026-11-30T00:00:00Z");
const rates = new Map([["2026-11-30", { base: "EUR", date: "2026-11-30", rates: { USD: 1.25 } }]]);

function balancesOf(result: ReturnType<typeof calculateBalances>) {
  if (!result.ok) throw new Error("expected balances");
  return result.balances;
}

describe("calculateBalances + simplifyDebts", () => {
  it("nets expenses and settlements, converting to the group currency", () => {
    const result = calculateBalances(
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
    const balances = balancesOf(result);
    // 25 USD at 1.25 USD/EUR = 20 EUR owed by b to a
    expect(balances.get("a")?.netAmount.toFixed(2)).toBe("20.00");
    expect(balances.get("b")?.netAmount.toFixed(2)).toBe("-20.00");
    expect(result.ok && result.isApproximate).toBe(false);

    const debts = simplifyDebts(balances);
    expect(debts).toHaveLength(1);
    expect(debts[0]).toMatchObject({ fromUserId: "b", toUserId: "a" });
    expect(debts[0]!.amount.toFixed(2)).toBe("20.00");
  });

  it("a settlement clears the debt", () => {
    const balances = balancesOf(
      calculateBalances(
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
      )
    );
    expect(simplifyDebts(balances)).toEqual([]);
    expect(balances.get("a")?.netAmount.equals(new Decimal(0))).toBe(true);
  });

  it("refuses to calculate when a currency has no rate, listing what is missing", () => {
    const result = calculateBalances(
      [
        {
          date: day,
          currency: "GBP",
          amount: "10",
          payerId: "a",
          splits: [{ userId: "b", amount: "10" }],
        },
      ],
      [],
      "EUR",
      rates
    );
    expect(result).toEqual({ ok: false, missing: [{ currency: "GBP", date: "2026-11-30" }] });
  });

  it("uses the latest rate for a currency missing from its day, flagged as approximate", () => {
    const withLatest = new Map<string, ExchangeRates>([
      ...rates,
      ["latest", { base: "EUR", date: "latest", rates: { USD: 1.2, GBP: 0.8 } }],
    ]);
    const result = calculateBalances(
      [
        {
          date: day,
          currency: "GBP",
          amount: "8",
          payerId: "a",
          splits: [{ userId: "b", amount: "8" }],
        },
      ],
      [],
      "EUR",
      withLatest
    );
    expect(result.ok && result.isApproximate).toBe(true);
    expect(balancesOf(result).get("a")?.netAmount.toFixed(2)).toBe("10.00");
  });
});
