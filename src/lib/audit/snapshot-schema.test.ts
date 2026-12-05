import { describe, expect, it } from "vitest";

import { expenseSnapshotSchema } from "./snapshot-schema";

const split = {
  userId: "a",
  userName: "Alice",
  amount: "10.00",
  percentage: null,
  isLocked: false,
};

describe("expenseSnapshotSchema", () => {
  it("reads every kind of entry", () => {
    const entries = [
      { action: "CREATED" },
      { action: "UPDATED", delta: { amount: { from: "10.00", to: "12.00" } } },
      { action: "REVERTED", delta: {} },
      {
        action: "DELETED",
        state: {
          title: "Dinner",
          amount: "10.00",
          currency: "EUR",
          splitMode: "LOCK",
          date: "2026-12-01",
          payerId: "a",
          payerName: "Alice",
          splits: [split],
        },
      },
    ];
    for (const entry of entries) expect(expenseSnapshotSchema.parse(entry)).toEqual(entry);
  });

  it("rejects malformed entries", () => {
    expect(expenseSnapshotSchema.safeParse({ action: "UPDATED" }).success).toBe(false);
    expect(
      expenseSnapshotSchema.safeParse({ action: "UPDATED", delta: { amount: { from: 10 } } })
        .success
    ).toBe(false);
    expect(expenseSnapshotSchema.safeParse({ action: "MOVED" }).success).toBe(false);
  });
});
