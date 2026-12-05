import { db } from "@/lib/db";
import type { ExchangeRates } from "@/types/currency";

import { isRatesCacheFresh, RATES_CACHE_TTL_MS } from "./cache-freshness";
import { withEuroPegs } from "./euro-pegs";
import { type RateEntry, ratesAsOf } from "./rates-response";

const BASE_URL = "https://api.frankfurter.dev/v2";

// ── Request deduplication ──────────────────────────────────────────
// If the same fetch is already in-flight, reuse that promise.

const inflight = new Map<string, Promise<ExchangeRates>>();

// ── Helpers ────────────────────────────────────────────────────────

function isCacheFresh(cached: { fetchedAt: Date }, date: string): boolean {
  return isRatesCacheFresh(cached.fetchedAt, date);
}

function toExchangeRates(base: string, date: string, rates: Record<string, number>): ExchangeRates {
  return { base, date, rates: withEuroPegs(base, rates) };
}

function upsertRates(base: string, date: string, rates: Record<string, number>, fetchedAt: Date) {
  return db.exchangeRateCache.upsert({
    where: { baseCurrency_date: { baseCurrency: base, date } },
    create: { baseCurrency: base, date, rates, fetchedAt },
    update: { rates, fetchedAt },
  });
}

async function fetchEntries(query: string): Promise<RateEntry[]> {
  const res = await fetch(`${BASE_URL}/rates?${query}`, {
    next: { revalidate: RATES_CACHE_TTL_MS / 1000 },
  });
  if (!res.ok) throw new Error(`Frankfurter API error: ${res.status}`);
  return (await res.json()) as RateEntry[];
}

// ── Single-date fetch with dedup ───────────────────────────────────

/** Caches only the requested date: other dates in the response hold just the quotes last published then. */
async function _doFetch(base: string, date: string): Promise<ExchangeRates> {
  const query = date === "latest" ? `base=${base}` : `base=${base}&date=${date}`;
  const entries = await fetchEntries(query);
  const rates = ratesAsOf(entries, date);
  if (Object.keys(rates).length === 0) throw new Error("No rates returned");

  await upsertRates(base, date, rates, new Date());
  return toExchangeRates(base, date, rates);
}

/** Deduplicated single-date fetch. */
function fetchAndCacheRates(base: string, date: string): Promise<ExchangeRates> {
  const key = `${base}:${date}`;
  const existing = inflight.get(key);
  if (existing) return existing;

  const promise = _doFetch(base, date).finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

// ── Time series fetch (single request for a date range) ────────────

async function fetchAndCacheRange(
  base: string,
  fromDate: string,
  toDate: string,
  neededDates: string[]
): Promise<Map<string, ExchangeRates>> {
  const entries = await fetchEntries(`base=${base}&from=${fromDate}&to=${toDate}`);
  const fetchedAt = new Date();
  const result = new Map<string, ExchangeRates>();
  const writes: ReturnType<typeof upsertRates>[] = [];

  // Weekends and holidays get the last rate published before them.
  for (const date of neededDates) {
    const rates = ratesAsOf(entries, date);
    if (Object.keys(rates).length === 0) continue;
    result.set(date, toExchangeRates(base, date, rates));
    writes.push(upsertRates(base, date, rates, fetchedAt));
  }

  if (writes.length > 0) {
    await db.$transaction(writes);
  }

  return result;
}

// ── Public API ─────────────────────────────────────────────────────

export async function fetchRates(base: string, date: string = "latest"): Promise<ExchangeRates> {
  const cached = await db.exchangeRateCache.findUnique({
    where: { baseCurrency_date: { baseCurrency: base, date } },
    select: { date: true, rates: true, fetchedAt: true },
  });

  if (cached && isCacheFresh(cached, date)) {
    return toExchangeRates(base, cached.date, cached.rates as Record<string, number>);
  }

  return fetchAndCacheRates(base, date);
}

export async function fetchRatesMap(base: string, dates: string[]) {
  const uniqueDates = [...new Set(dates)];
  const ratesByDate = new Map<string, ExchangeRates>();

  if (uniqueDates.length === 0) {
    return { ratesByDate, staleDates: [] as string[] };
  }

  // Check cache for all requested dates
  const cachedRates = await db.exchangeRateCache.findMany({
    where: { baseCurrency: base, date: { in: uniqueDates } },
    select: { date: true, rates: true, fetchedAt: true },
  });

  for (const cached of cachedRates) {
    if (isCacheFresh(cached, cached.date)) {
      ratesByDate.set(
        cached.date,
        toExchangeRates(base, cached.date, cached.rates as Record<string, number>)
      );
    }
  }

  // Split missing dates into "latest" (single fetch) and historical (time series)
  const missingDates = uniqueDates.filter((d) => !ratesByDate.has(d));
  if (missingDates.length === 0) {
    return { ratesByDate, staleDates: [] as string[] };
  }

  const needsLatest = missingDates.includes("latest");
  const historicalMissing = missingDates.filter((d) => d !== "latest");

  // Build fetch promises
  const fetches: Promise<void>[] = [];

  if (needsLatest) {
    fetches.push(
      fetchAndCacheRates(base, "latest")
        .then((r) => {
          ratesByDate.set("latest", r);
        })
        .catch((e) => {
          console.warn("[fetchRatesMap] latest fetch failed:", e);
        })
    );
  }

  if (historicalMissing.length === 1) {
    // Single date — use the single-date endpoint (deduped)
    const date = historicalMissing[0]!;
    fetches.push(
      fetchAndCacheRates(base, date)
        .then((r) => {
          ratesByDate.set(date, r);
        })
        .catch((e) => {
          console.warn(`[fetchRatesMap] fetch ${date} failed:`, e);
        })
    );
  } else if (historicalMissing.length > 1) {
    // Multiple dates — use time series (1 request for the whole range)
    const sorted = historicalMissing.sort();
    const from = sorted[0]!;
    const to = sorted[sorted.length - 1]!;
    fetches.push(
      fetchAndCacheRange(base, from, to, historicalMissing)
        .then((rangeMap) => {
          for (const [date, rates] of rangeMap) {
            ratesByDate.set(date, rates);
          }
        })
        .catch((e) => {
          console.warn(`[fetchRatesMap] range ${from}..${to} failed:`, e);
        })
    );
  }

  await Promise.all(fetches);

  const staleDates = missingDates.filter((d) => !ratesByDate.has(d));
  return { ratesByDate, staleDates };
}
