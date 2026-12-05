import { describe, expect, it } from "vitest";

import { addDays, dayKey, formatDay } from "./dates";

// The unit tests run west of UTC (vitest.config.ts), where these dates are the previous local day.
describe("dates", () => {
  const stored = new Date("2026-12-01T00:00:00Z");

  it("keeps the stored calendar day", () => {
    expect(dayKey(stored)).toBe("2026-12-01");
    expect(formatDay(stored)).toBe("12/1/2026");
    expect(formatDay("2026-12-01", { month: "long" })).toBe("December");
  });

  it("adds days across month ends", () => {
    expect(addDays("2026-11-30", 6)).toBe("2026-12-06");
  });
});
