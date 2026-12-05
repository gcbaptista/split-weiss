import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type { ExchangeRates } from "@/types/currency";

import { calculateBalances } from "./calculator";
import { memberHistory } from "./member-history";

const rates = new Map<string, ExchangeRates>([
  ["2026-12-03", { base: "EUR", date: "2026-12-03", rates: { GBP: 0.83362 } }],
]);

const expense = (
  id: string,
  date: string,
  currency: string,
  payerId: string,
  shares: string[]
) => ({
  id,
  date: new Date(`${date}T00:00:00Z`),
  currency,
  amount: shares.reduce((sum, share) => sum.plus(share), new Decimal(0)).toFixed(2),
  payerId,
  splits: [
    { userId: "a", amount: shares[0]! },
    { userId: "b", amount: shares[1]! },
  ],
});

const expenses = [
  expense("e1", "2026-12-01", "EUR", "a", ["0.10", "0.20"]),
  expense("e2", "2026-12-02", "EUR", "a", ["0.10", "0.10"]),
  expense("e3", "2026-12-03", "GBP", "b", ["69.50", "69.50"]),
];
const settlements = [
  {
    id: "s1",
    date: new Date("2026-12-04T00:00:00Z"),
    currency: "EUR",
    amount: "10.00",
    fromUserId: "b",
    toUserId: "a",
  },
];

describe("memberHistory", () => {
  it("lists newest first with each item's impact and the balance after it", () => {
    const history = memberHistory("a", expenses, settlements, "EUR", rates);
    expect(history.map((h) => h.id)).toEqual([
      "settlement-s1",
      "expense-e3",
      "expense-e2",
      "expense-e1",
    ]);
    expect(history.map((h) => h.impact.toFixed(2))).toEqual(["-10.00", "-83.37", "0.10", "0.20"]);
    // 0.1 + 0.2 is exactly 0.3 in Decimal (0.30000000000000004 in floats)
    expect(history[2]!.runningBalance.toString()).toBe("0.3");
  });

  it("ends at the member's net balance", () => {
    const result = calculateBalances(expenses, settlements, "EUR", rates);
    if (!result.ok) throw new Error("expected balances");
    for (const member of ["a", "b"]) {
      const [latest] = memberHistory(member, expenses, settlements, "EUR", rates);
      expect(latest!.runningBalance.equals(result.balances.get(member)!.netAmount)).toBe(true);
    }
  });

  it("skips items the member isn't part of", () => {
    expect(memberHistory("c", expenses, settlements, "EUR", rates)).toEqual([]);
  });
});
