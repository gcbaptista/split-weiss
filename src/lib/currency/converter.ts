/**
 * @file Picks a rate for an item's date and converts amounts to the group currency; never guesses a
 * rate.
 */
import Decimal from "decimal.js";

import { dayKey } from "@/lib/dates";
import type { ExchangeRates } from "@/types/currency";

export type RatesByDate = ReadonlyMap<string, ExchangeRates>;

function quotes(rates: ExchangeRates, currency: string): boolean {
  return currency === rates.base || typeof rates.rates[currency] === "number";
}

/** Thrown by `convert()` instead of guessing a rate. */
export class MissingRateError extends Error {
  constructor(from: string, to: string) {
    super(`No exchange rate for ${from} → ${to}`);
    this.name = "MissingRateError";
  }
}

export function convert(
  amount: Decimal | string | number,
  from: string,
  to: string,
  rates: ExchangeRates
): Decimal {
  if (from === to) return new Decimal(amount);
  if (!quotes(rates, from) || !quotes(rates, to)) throw new MissingRateError(from, to);
  const fromRate = from === rates.base ? new Decimal(1) : new Decimal(rates.rates[from]!);
  const toRate = to === rates.base ? new Decimal(1) : new Decimal(rates.rates[to]!);
  return new Decimal(amount).div(fromRate).mul(toRate);
}

export type RatePick = { rates: ExchangeRates; isApproximate: boolean };

/**
 * Rates to convert `currency` to `groupCurrency` for an item dated `date`: that day's rates if they
 * quote the currency, else the latest rates (approximate). Undefined when neither has it.
 */
export function pickRates(
  ratesByDate: RatesByDate,
  date: Date,
  currency: string,
  groupCurrency: string
): RatePick | undefined {
  const covers = (r: ExchangeRates | undefined): r is ExchangeRates =>
    r !== undefined && quotes(r, currency) && quotes(r, groupCurrency);

  const exact = ratesByDate.get(dayKey(date));
  if (covers(exact)) return { rates: exact, isApproximate: false };
  const latest = ratesByDate.get("latest");
  if (covers(latest)) return { rates: latest, isApproximate: true };
  return undefined;
}

/** `amount` in the group currency, or undefined when no rate is available. */
export function convertToGroup(
  amount: Decimal | string | number,
  currency: string,
  date: Date,
  groupCurrency: string,
  ratesByDate: RatesByDate
): Decimal | undefined {
  if (currency === groupCurrency) return new Decimal(amount);
  const pick = pickRates(ratesByDate, date, currency, groupCurrency);
  return pick && convert(amount, currency, groupCurrency, pick.rates);
}

export interface MissingRate {
  currency: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface RateCoverage {
  /** Some item uses a rate from another day. */
  isApproximate: boolean;
  /** Items with no rate at all, one entry per currency and date. */
  missing: MissingRate[];
}

export function rateCoverage(
  items: { date: Date; currency: string }[],
  groupCurrency: string,
  ratesByDate: RatesByDate
): RateCoverage {
  let isApproximate = false;
  const missing = new Map<string, MissingRate>();
  for (const item of items) {
    if (item.currency === groupCurrency) continue;
    const pick = pickRates(ratesByDate, item.date, item.currency, groupCurrency);
    if (pick) {
      isApproximate ||= pick.isApproximate;
      continue;
    }
    const date = dayKey(item.date);
    missing.set(`${item.currency}:${date}`, { currency: item.currency, date });
  }
  return { isApproximate, missing: [...missing.values()] };
}

/** `ratesByDate` keeping only the given currencies, to send less to the browser. */
export function onlyCurrencies(
  ratesByDate: RatesByDate,
  currencies: ReadonlySet<string>
): Record<string, ExchangeRates> {
  return Object.fromEntries(
    [...ratesByDate].map(([date, r]) => [
      date,
      {
        ...r,
        rates: Object.fromEntries(Object.entries(r.rates).filter(([c]) => currencies.has(c))),
      },
    ])
  );
}

/**
 * The dates to request rates for so `items` can be converted, plus "latest" as the fallback.
 * Empty when every item is already in the group currency.
 */
export function rateDatesFor(
  items: { date: Date; currency: string }[],
  groupCurrency: string
): string[] {
  const dates = new Set(
    items.filter((i) => i.currency !== groupCurrency).map((i) => dayKey(i.date))
  );
  return dates.size === 0 ? [] : [...dates, "latest"];
}
