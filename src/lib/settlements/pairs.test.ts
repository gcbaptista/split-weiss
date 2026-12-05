import { describe, expect, it } from "vitest";

import { buildPairs, type DebtItem } from "./pairs";

const members = [
  { id: "a", name: "Alice" },
  { id: "b", name: "Bob" },
  { id: "c", name: "Carol" },
];
const debt = (fromUserId: string, toUserId: string, amount: string): DebtItem => ({
  fromUserId,
  toUserId,
  amount,
  fromName: fromUserId,
  toName: toUserId,
});
const settlement = (id: string, fromUserId: string, toUserId: string) => ({
  id,
  fromUserId,
  toUserId,
});
const none = new Set<string>();

describe("buildPairs", () => {
  it("lists my outstanding debts first, then by amount, then settled pairs", () => {
    const pairs = buildPairs(
      [debt("b", "c", "50.00"), debt("c", "a", "5.00"), debt("b", "a", "9.50")],
      [settlement("s1", "a", "b")],
      members,
      { settlingKeys: none, hiddenSettlementIds: none, currentMemberId: "a" }
    );
    expect(pairs.map((p) => p.key)).toEqual(["b:a", "c:a", "b:c", "a:b"]);
    expect(pairs[3]).toMatchObject({ fromName: "Alice", toName: "Bob", debt: null });
  });

  it("compares amounts as decimals", () => {
    const pairs = buildPairs([debt("a", "b", "9.99"), debt("b", "c", "10.00")], [], members, {
      settlingKeys: none,
      hiddenSettlementIds: none,
      currentMemberId: null,
    });
    expect(pairs.map((p) => p.key)).toEqual(["b:c", "a:b"]);
  });

  it("shows a pair being settled as settled and hides deleted settlements", () => {
    const pairs = buildPairs(
      [debt("a", "b", "10.00")],
      [settlement("s1", "a", "b"), settlement("s2", "a", "b")],
      members,
      {
        settlingKeys: new Set(["a:b"]),
        hiddenSettlementIds: new Set(["s1"]),
        currentMemberId: null,
      }
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.debt).toBeNull();
    expect(pairs[0]!.settlements.map((s) => s.id)).toEqual(["s2"]);
  });
});
