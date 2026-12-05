/**
 * @file Groups debts and past settlements into one entry per payer → receiver pair for the
 * settle-up page.
 */
import Decimal from "decimal.js";

export interface DebtItem {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: string;
}

export interface SettlementPair<S> {
  key: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  toName: string;
  /** Null once the pair is settled. */
  debt: DebtItem | null;
  settlements: S[];
}

export const pairKey = (p: { fromUserId: string; toUserId: string }) =>
  `${p.fromUserId}:${p.toUserId}`;

interface BuildPairsOptions {
  /** Pairs settled locally, shown as settled until `debts` catches up. */
  settlingKeys: ReadonlySet<string>;
  /** Settlements deleted locally, hidden until the page refreshes. */
  hiddenSettlementIds: ReadonlySet<string>;
  currentMemberId: string | null | undefined;
}

/**
 * One entry per (from → to) pair with its outstanding debt and past settlements. Outstanding
 * pairs come first: the current member's, then by amount. Settled pairs keep their order.
 */
export function buildPairs<S extends { id: string; fromUserId: string; toUserId: string }>(
  debts: DebtItem[],
  settlements: S[],
  members: { id: string; name: string }[],
  { settlingKeys, hiddenSettlementIds, currentMemberId }: BuildPairsOptions
): SettlementPair<S>[] {
  const pairs = new Map<string, SettlementPair<S>>();
  for (const debt of debts) {
    const key = pairKey(debt);
    pairs.set(key, {
      key,
      fromUserId: debt.fromUserId,
      toUserId: debt.toUserId,
      fromName: debt.fromName,
      toName: debt.toName,
      debt: settlingKeys.has(key) ? null : debt,
      settlements: [],
    });
  }

  const names = new Map(members.map((m) => [m.id, m.name]));
  for (const settlement of settlements) {
    if (hiddenSettlementIds.has(settlement.id)) continue;
    const key = pairKey(settlement);
    const existing = pairs.get(key);
    if (existing) {
      existing.settlements.push(settlement);
      continue;
    }
    pairs.set(key, {
      key,
      fromUserId: settlement.fromUserId,
      toUserId: settlement.toUserId,
      fromName: names.get(settlement.fromUserId) ?? "?",
      toName: names.get(settlement.toUserId) ?? "?",
      debt: null,
      settlements: [settlement],
    });
  }

  const involvesMe = (p: SettlementPair<S>) =>
    !!currentMemberId && (p.fromUserId === currentMemberId || p.toUserId === currentMemberId);

  return [...pairs.values()].sort((a, b) => {
    if (!a.debt || !b.debt) return Number(!a.debt) - Number(!b.debt);
    if (involvesMe(a) !== involvesMe(b)) return involvesMe(a) ? -1 : 1;
    return new Decimal(b.debt.amount).comparedTo(a.debt.amount);
  });
}
