/** @file Group total spend and each member's paid/share amounts, in the group currency. */
import Decimal from "decimal.js";

import { convertToGroup, type RatesByDate } from "@/lib/currency/converter";

interface SpendingExpense {
  date: Date;
  currency: string;
  amount: { toString(): string };
  payerId: string;
  splits: { userId: string; amount: { toString(): string } }[];
}

export interface MemberSpending {
  paid: Decimal;
  share: Decimal;
}

/**
 * The group's total spend and what each member paid and owes, in the group currency.
 * Callers must have checked that every rate exists.
 */
export function groupSpending(
  expenses: SpendingExpense[],
  groupCurrency: string,
  ratesByDate: RatesByDate
): { total: Decimal; byMember: Map<string, MemberSpending> } {
  const toGroup = (amount: { toString(): string }, currency: string, date: Date) =>
    convertToGroup(amount.toString(), currency, date, groupCurrency, ratesByDate) ?? new Decimal(0);

  let total = new Decimal(0);
  const byMember = new Map<string, MemberSpending>();
  const spendingOf = (userId: string) => {
    let spending = byMember.get(userId);
    if (!spending) {
      spending = { paid: new Decimal(0), share: new Decimal(0) };
      byMember.set(userId, spending);
    }
    return spending;
  };

  for (const expense of expenses) {
    const amount = toGroup(expense.amount, expense.currency, expense.date);
    total = total.plus(amount);
    const payer = spendingOf(expense.payerId);
    payer.paid = payer.paid.plus(amount);
    for (const split of expense.splits) {
      const member = spendingOf(split.userId);
      member.share = member.share.plus(toGroup(split.amount, expense.currency, expense.date));
    }
  }
  return { total, byMember };
}
