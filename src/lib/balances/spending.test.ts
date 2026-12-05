import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type { ExchangeRates } from "@/types/currency";

import { groupSpending } from "./spending";

const rates = new Map<string, ExchangeRates>([
  ["2026-12-03", { base: "EUR", date: "2026-12-03", rates: { GBP: 0.5 } }],
]);
const expense = (currency: string, payerId: string, shares: [string, string][]) => ({
  date: new Date("2026-12-03T00:00:00Z"),
  currency,
  amount: shares.reduce((sum, [, a]) => sum.plus(a), new Decimal(0)).toFixed(2),
  payerId,
  splits: shares.map(([userId, amount]) => ({ userId, amount })),
});

describe("groupSpending", () => {
  it("totals what each member paid and owes in the group currency", () => {
    const { total, byMember } = groupSpending(
      [
        expense("EUR", "a", [
          ["a", "10.00"],
          ["b", "20.00"],
        ]),
        expense("GBP", "b", [["a", "5.00"]]),
      ],
      "EUR",
      rates
    );
    expect(total.toString()).toBe("40");
    expect(byMember.get("a")!.paid.toString()).toBe("30");
    expect(byMember.get("a")!.share.toString()).toBe("20");
    expect(byMember.get("b")!.paid.toString()).toBe("10");
    expect(byMember.get("b")!.share.toString()).toBe("20");
  });
});
