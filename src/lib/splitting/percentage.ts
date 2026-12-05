/** @file PERCENTAGE split mode: amounts from percentages that sum to 100. */
import Decimal from "decimal.js";

import { UserFacingError } from "@/lib/errors";

import type { SplitInput, SplitResult } from "./index";
import { seededShuffle } from "./index";

/** Percentages must sum to exactly 100; leftover pennies are distributed deterministically. */
export function calculatePercentage(total: Decimal | string, inputs: SplitInput[]): SplitResult[] {
  const t = new Decimal(total);
  if (inputs.length === 0) throw new UserFacingError("Include at least one person");

  let percentageSum = new Decimal(0);
  for (const inp of inputs) {
    const raw = inp.percentage?.trim();
    if (!raw || Number.isNaN(Number(raw)))
      throw new UserFacingError("Every percentage must be filled in");
    const p = new Decimal(raw);
    if (p.isNegative() || p.greaterThan(100)) {
      throw new UserFacingError("Percentages must be between 0 and 100");
    }
    percentageSum = percentageSum.plus(p);
  }
  if (!percentageSum.equals(100)) {
    throw new UserFacingError(
      `Percentages must add up to 100 (currently ${percentageSum.toString()})`
    );
  }

  const results = inputs.map((inp) => ({
    userId: inp.userId,
    amount: t
      .mul(new Decimal(inp.percentage ?? "0").div(100))
      .toDecimalPlaces(2, Decimal.ROUND_DOWN),
    isLocked: false,
    percentage: new Decimal(inp.percentage!).toDecimalPlaces(2),
  }));
  const sum = results.reduce((s, r) => s.plus(r.amount), new Decimal(0));
  const remainder = t.minus(sum);
  const pennies = remainder.div("0.01").toDecimalPlaces(0).toNumber();

  // Deterministically distribute remainder pennies
  const seed = `${t.toString()}:${inputs.map((i) => `${i.userId}:${i.percentage}`).join(",")}`;
  const shuffled = seededShuffle(
    results.map((_, i) => i),
    seed
  );
  for (let i = 0; i < pennies; i++) {
    // Non-null: modulo guarantees index is in-bounds; results and shuffled have the same length
    const idx = shuffled[i % shuffled.length]!;
    results[idx]!.amount = results[idx]!.amount.plus("0.01");
  }
  return results;
}
