import Decimal from "decimal.js";

import type { ExchangeRates } from "@/types/currency";

export function convert(
  amount: Decimal | string | number,
  from: string,
  to: string,
  rates: ExchangeRates
): Decimal {
  if (from === to) return new Decimal(amount);
  const base = rates.base;
  const r = rates.rates;
  // All rates are relative to base currency
  const fromRate = from === base ? new Decimal(1) : new Decimal(r[from] ?? 1);
  const toRate = to === base ? new Decimal(1) : new Decimal(r[to] ?? 1);
  // Triangulate: amount / fromRate * toRate
  return new Decimal(amount).div(fromRate).mul(toRate);
}

/**
 * Whether every (date, currency) pair can actually be converted to `groupCurrency`.
 * convert() falls back to a 1:1 rate when a currency is missing from the
 * rates, so callers use this to warn instead of silently showing wrong totals.
 */
export function hasAllRates(
  items: { date: Date; currency: string }[],
  groupCurrency: string,
  ratesByDate: Map<string, ExchangeRates>
): boolean {
  return items.every((item) => {
    if (item.currency === groupCurrency) return true;
    const rates =
      ratesByDate.get(item.date.toISOString().slice(0, 10)) ?? ratesByDate.get("latest");
    if (!rates) return false;
    return item.currency === rates.base || typeof rates.rates[item.currency] === "number";
  });
}
