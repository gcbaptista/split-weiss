/**
 * @file One member's expenses and settlements with running balances, for the balances breakdown.
 */
import Decimal from "decimal.js";

import { convertToGroup, type RatesByDate } from "@/lib/currency/converter";

interface HistoryExpense {
  id: string;
  date: Date | string;
  currency: string;
  amount: string;
  payerId: string;
  splits: { userId: string; amount: string }[];
}

interface HistorySettlement {
  id: string;
  date: Date | string;
  currency: string;
  amount: string;
  fromUserId: string;
  toUserId: string;
}

type HistoryEntry<E, S> =
  | { kind: "expense"; id: string; date: Date; expense: E; impact: Decimal }
  | { kind: "settlement"; id: string; date: Date; settlement: S; impact: Decimal };

export type MemberHistoryItem<E, S> = HistoryEntry<E, S> & { runningBalance: Decimal };

/**
 * A member's expenses and settlements, newest first, each with its effect on the member's balance
 * and the balance after it, in the group currency. Callers must have checked that every rate exists.
 */
export function memberHistory<E extends HistoryExpense, S extends HistorySettlement>(
  memberId: string,
  expenses: E[],
  settlements: S[],
  groupCurrency: string,
  ratesByDate: RatesByDate
): MemberHistoryItem<E, S>[] {
  const toGroup = (amount: string, currency: string, date: Date) =>
    convertToGroup(amount, currency, date, groupCurrency, ratesByDate) ?? new Decimal(0);

  const items: HistoryEntry<E, S>[] = [];

  for (const expense of expenses) {
    const date = new Date(expense.date);
    const share = expense.splits.find((s) => s.userId === memberId);
    const isPayer = expense.payerId === memberId;
    if (!isPayer && !share) continue;

    const paid = isPayer ? toGroup(expense.amount, expense.currency, date) : new Decimal(0);
    const owed = share ? toGroup(share.amount, expense.currency, date) : new Decimal(0);
    items.push({
      kind: "expense",
      id: `expense-${expense.id}`,
      date,
      expense,
      impact: paid.minus(owed),
    });
  }

  for (const settlement of settlements) {
    const isFrom = settlement.fromUserId === memberId;
    if (!isFrom && settlement.toUserId !== memberId) continue;

    const date = new Date(settlement.date);
    const amount = toGroup(settlement.amount, settlement.currency, date);
    items.push({
      kind: "settlement",
      id: `settlement-${settlement.id}`,
      date,
      settlement,
      impact: isFrom ? amount : amount.negated(),
    });
  }

  items.sort((a, b) => a.date.getTime() - b.date.getTime());
  let running = new Decimal(0);
  const withBalance = items.map((item) => {
    running = running.plus(item.impact);
    return { ...item, runningBalance: running };
  });
  return withBalance.reverse();
}
