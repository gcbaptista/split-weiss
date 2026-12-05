/**
 * @file Editing percentage splits in the form: spreading 100% over the people who aren't
 * locked. The saved amounts are computed separately by calculatePercentage().
 */
import Decimal from "decimal.js";

export interface PercentageRow {
  isIncluded: boolean;
  isLocked: boolean;
  percentage: string;
}

/** `total` in `n` parts rounded down to cents; the last part takes what's left. */
export function spreadEvenly(total: Decimal, n: number): Decimal[] {
  if (n <= 0) return [];
  const each = total.div(n).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  return [...Array<Decimal>(n - 1).fill(each), total.minus(each.times(n - 1))];
}

/** A typed percentage, or 0 while it is empty or partial. */
function percentageOf(raw: string): Decimal {
  try {
    const value = new Decimal(raw.trim());
    return value.isFinite() ? value : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

function assign<R extends PercentageRow>(
  rows: R[],
  shares: Decimal[],
  receives: (r: R) => boolean
) {
  let next = 0;
  return rows.map((row) => {
    if (!receives(row)) return row;
    const share = shares[next++];
    return share ? { ...row, percentage: share.toString() } : row;
  });
}

/** Locked rows keep their percentage; the other included rows share what's left of 100. */
export function redistributePercentages<R extends PercentageRow>(rows: R[]): R[] {
  const lockedSum = rows
    .filter((r) => r.isIncluded && r.isLocked)
    .reduce((sum, r) => sum.plus(percentageOf(r.percentage)), new Decimal(0));
  const receives = (r: R) => r.isIncluded && !r.isLocked;
  const remaining = Decimal.max(0, new Decimal(100).minus(lockedSum));
  return assign(rows, spreadEvenly(remaining, rows.filter(receives).length), receives);
}

/** Everyone included gets an equal share of 100 and nothing stays locked. */
export function evenPercentages<R extends PercentageRow>(rows: R[]): R[] {
  const reset = rows.map((r) => ({ ...r, isLocked: false, percentage: "" }));
  const included = reset.filter((r) => r.isIncluded).length;
  return assign(reset, spreadEvenly(new Decimal(100), included), (r) => r.isIncluded);
}
