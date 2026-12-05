/** @file When a cached `ExchangeRateCache` row is still fresh. */
export const RATES_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // upstream updates daily

// Rates for recent dates can still change (published late in the day, or the
// date had none yet and borrowed the previous one). Covers weekends and holidays.
const SETTLED_AFTER_DAYS = 4;

/** Old dates are cached forever; "latest", recent and future dates expire after the TTL. */
export function isRatesCacheFresh(fetchedAt: Date, date: string, now = Date.now()): boolean {
  const settledBefore = new Date(now - SETTLED_AFTER_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  if (date !== "latest" && date < settledBefore) return true;
  return now - fetchedAt.getTime() < RATES_CACHE_TTL_MS;
}
