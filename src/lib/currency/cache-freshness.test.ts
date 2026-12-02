import { describe, expect, it } from "vitest";

import { isRatesCacheFresh, RATES_CACHE_TTL_MS } from "./cache-freshness";

const now = Date.parse("2026-12-02T12:00:00Z");
const justFetched = new Date(now - 60_000);
const fetchedLongAgo = new Date(now - RATES_CACHE_TTL_MS - 60_000);

describe("isRatesCacheFresh", () => {
  it("keeps old dates forever", () => {
    expect(isRatesCacheFresh(fetchedLongAgo, "2026-11-01", now)).toBe(true);
  });

  it("expires latest, recent and future dates after the TTL", () => {
    for (const date of ["latest", "2026-12-02", "2026-11-29", "2027-01-15"]) {
      expect(isRatesCacheFresh(justFetched, date, now), date).toBe(true);
      expect(isRatesCacheFresh(fetchedLongAgo, date, now), date).toBe(false);
    }
  });
});
