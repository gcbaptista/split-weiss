import { describe, expect, it } from "vitest";

import {
  activeFilterCount,
  compareByGroupAmount,
  filterExpenses,
  groupExpenses,
  NO_FILTERS,
  sortExpenses,
  weekStart,
} from "./filters";

const yen = { id: "yen", amount: "1000.00", currency: "JPY" };
const euro = { id: "euro", amount: "100.00", currency: "EUR" };
const unrated = { id: "unrated", amount: "5.00", currency: "GBP" };
const converted = { yen: "6.10" };

const sortIds = (direction: "asc" | "desc") =>
  [yen, unrated, euro]
    .sort((a, b) => compareByGroupAmount(a, b, "EUR", converted, direction))
    .map((e) => e.id);

describe("compareByGroupAmount", () => {
  it("compares foreign expenses by their group-currency value", () => {
    expect(sortIds("desc")).toEqual(["euro", "yen", "unrated"]);
    expect(sortIds("asc")).toEqual(["yen", "euro", "unrated"]);
  });

  it("compares amounts as decimals", () => {
    const a = { id: "a", amount: "9.99", currency: "EUR" };
    const b = { id: "b", amount: "10.00", currency: "EUR" };
    expect(compareByGroupAmount(a, b, "EUR", {}, "asc")).toBeLessThan(0);
  });
});

const expense = (id: string, day: string, payerId = "a", splitUsers = ["a"]) => ({
  id,
  title: `Expense ${id}`,
  amount: "10.00",
  currency: "EUR",
  date: new Date(`${day}T00:00:00Z`),
  payerId,
  splits: splitUsers.map((userId) => ({ userId })),
});

// Run with TZ=America/New_York as well: stored dates are UTC midnight, the previous local day there.
describe("filterExpenses", () => {
  const list = [
    expense("1", "2026-11-30"),
    expense("2", "2026-12-01"),
    expense("3", "2026-12-02", "b", ["b"]),
  ];

  it("includes both ends of the date range, by calendar day", () => {
    const ids = filterExpenses(
      list,
      { ...NO_FILTERS, dateFrom: "2026-12-01", dateTo: "2026-12-01" },
      null
    ).map((e) => e.id);
    expect(ids).toEqual(["2"]);
  });

  it("keeps only the current member's expenses when asked", () => {
    expect(filterExpenses(list, { ...NO_FILTERS, onlyMine: true }, "b").map((e) => e.id)).toEqual([
      "3",
    ]);
  });

  it("counts the panel filters but not the search box", () => {
    expect(
      activeFilterCount({ ...NO_FILTERS, query: "x", onlyMine: true, dateTo: "2026-12-01" })
    ).toBe(2);
  });
});

describe("grouping", () => {
  it("groups by the stored calendar day, week and month", () => {
    const list = [
      expense("1", "2026-11-30"),
      expense("2", "2026-12-01"),
      expense("3", "2026-12-06"),
    ];
    expect([...groupExpenses(list, "month").keys()]).toEqual(["2026-11", "2026-12"]);
    expect([...groupExpenses(list, "week").keys()]).toEqual(["2026-11-30"]);
    expect([...groupExpenses(list, "day").keys()]).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-06",
    ]);
  });

  it("starts weeks on Monday", () => {
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // Monday
  });
});

describe("sortExpenses", () => {
  it("sorts by date without changing the input", () => {
    const list = [expense("1", "2026-12-01"), expense("2", "2026-12-03")];
    expect(sortExpenses(list, "newest", "EUR", {}).map((e) => e.id)).toEqual(["2", "1"]);
    expect(list.map((e) => e.id)).toEqual(["1", "2"]);
  });
});
