import { describe, expect, it } from "vitest";

import { positiveAmountSchema } from "./common";
import { createExpenseSchema } from "./expense.schema";
import { createGroupSchema } from "./group.schema";
import { createSettlementSchema } from "./settlement.schema";

const baseExpense = {
  groupId: "g1",
  title: "Dinner",
  amount: "30",
  currency: "EUR",
  splitMode: "LOCK" as const,
  excludeFromBalances: false,
  payerId: "m1",
  date: "2026-11-30",
  splits: [{ userId: "m1" }, { userId: "m2" }],
};

describe("positiveAmountSchema", () => {
  it("rounds converted amounts to 2 decimals", () => {
    expect(positiveAmountSchema.parse("12.345678")).toBe("12.35");
    expect(positiveAmountSchema.parse("12.")).toBe("12.00");
  });

  it("rejects junk, signs, exponents, Infinity and zero", () => {
    for (const bad of ["1abc", "-5", "1e5", "Infinity", "0", "0.001", ""]) {
      expect(positiveAmountSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("createExpenseSchema", () => {
  it("accepts a valid expense", () => {
    expect(createExpenseSchema.safeParse(baseExpense).success).toBe(true);
  });

  it("rejects bad dates, unsupported currencies and duplicate split users", () => {
    expect(createExpenseSchema.safeParse({ ...baseExpense, date: "yesterday" }).success).toBe(
      false
    );
    expect(createExpenseSchema.safeParse({ ...baseExpense, date: "2026-02-31" }).success).toBe(
      false
    );
    expect(createExpenseSchema.safeParse({ ...baseExpense, currency: "XYZ" }).success).toBe(false);
    expect(
      createExpenseSchema.safeParse({
        ...baseExpense,
        splits: [{ userId: "m1" }, { userId: "m1" }],
      }).success
    ).toBe(false);
  });
});

describe("createSettlementSchema", () => {
  it("rejects settling with yourself", () => {
    const r = createSettlementSchema.safeParse({
      groupId: "g1",
      fromUserId: "m1",
      toUserId: "m1",
      amount: "10",
      currency: "EUR",
      date: "2026-11-30",
    });
    expect(r.success).toBe(false);
  });
});

describe("messages shown on form fields", () => {
  it("are error keys, not Zod's English text", () => {
    const expense = createExpenseSchema.safeParse({
      ...baseExpense,
      title: "",
      amount: "",
      date: "",
    });
    const group = createGroupSchema.safeParse({
      creatorName: "",
      name: "",
      currency: "EUR",
      password: "abc",
    });

    expect(expense.error?.issues.map((i) => i.message)).toEqual(
      expect.arrayContaining(["titleLength", "amountInvalid", "dateInvalid"])
    );
    expect(group.error?.issues.map((i) => i.message)).toEqual([
      "nameLength",
      "nameLength",
      "passwordTooShort",
    ]);
  });
});
