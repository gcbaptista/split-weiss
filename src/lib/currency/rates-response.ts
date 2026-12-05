/** @file Parses a Frankfurter `/rates` response into one date's rates. */
/** One entry of a Frankfurter v2 `/rates` response. */
export interface RateEntry {
  date: string;
  base: string;
  quote: string;
  rate: number;
}

/**
 * Rates in effect on `date` ("latest" = no cut-off): for each quote, its most recent entry on or
 * before that day. Each quote carries its own publication date, so one response mixes dates and
 * a single date's entries alone are an incomplete set.
 */
export function ratesAsOf(entries: RateEntry[], date: string): Record<string, number> {
  const best = new Map<string, RateEntry>();
  for (const entry of entries) {
    if (date !== "latest" && entry.date > date) continue;
    const current = best.get(entry.quote);
    if (!current || entry.date > current.date) best.set(entry.quote, entry);
  }
  return Object.fromEntries([...best].map(([quote, entry]) => [quote, entry.rate]));
}
