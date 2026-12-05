import { describe, expect, it } from "vitest";

import { compareByGroupAmount } from "./use-expense-filters";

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
