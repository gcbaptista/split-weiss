/**
 * @file Net balance per member across a group's expenses and settlements, in the group currency.
 */
import Decimal from "decimal.js";

import {
  convertToGroup,
  type MissingRate,
  MissingRateError,
  rateCoverage,
  type RatesByDate,
} from "@/lib/currency/converter";

interface ExpenseInput {
  date: Date;
  currency: string;
  amount: { toString(): string };
  payerId: string;
  splits: { userId: string; amount: { toString(): string } }[];
}

interface SettlementInput {
  date: Date;
  currency: string;
  amount: { toString(): string };
  fromUserId: string;
  toUserId: string;
}

export interface NetBalance {
  userId: string;
  netAmount: Decimal;
}

export type BalancesResult =
  | { ok: true; balances: Map<string, NetBalance>; isApproximate: boolean }
  | { ok: false; missing: MissingRate[] };

/** Net balance per member in the group currency. Refuses to guess when any rate is missing. */
export function calculateBalances(
  expenses: ExpenseInput[],
  settlements: SettlementInput[],
  groupCurrency: string,
  ratesByDate: RatesByDate
): BalancesResult {
  const coverage = rateCoverage([...expenses, ...settlements], groupCurrency, ratesByDate);
  if (coverage.missing.length > 0) return { ok: false, missing: coverage.missing };

  const balances = new Map<string, NetBalance>();

  function getOrCreate(userId: string): NetBalance {
    let balance = balances.get(userId);
    if (!balance) {
      balance = { userId, netAmount: new Decimal(0) };
      balances.set(userId, balance);
    }
    return balance;
  }

  function toGroup(amount: { toString(): string }, currency: string, date: Date): Decimal {
    const converted = convertToGroup(amount.toString(), currency, date, groupCurrency, ratesByDate);
    if (!converted) throw new MissingRateError(currency, groupCurrency); // excluded by the coverage check
    return converted;
  }

  for (const expense of expenses) {
    // Payer paid the full amount → credit them; each split member owes their share → debit them
    const payer = getOrCreate(expense.payerId);
    payer.netAmount = payer.netAmount.plus(toGroup(expense.amount, expense.currency, expense.date));
    for (const split of expense.splits) {
      const member = getOrCreate(split.userId);
      member.netAmount = member.netAmount.minus(
        toGroup(split.amount, expense.currency, expense.date)
      );
    }
  }

  for (const settlement of settlements) {
    // fromUser paid → credit them; toUser received → debit them
    const amount = toGroup(settlement.amount, settlement.currency, settlement.date);
    const from = getOrCreate(settlement.fromUserId);
    from.netAmount = from.netAmount.plus(amount);
    const to = getOrCreate(settlement.toUserId);
    to.netAmount = to.netAmount.minus(amount);
  }

  return { ok: true, balances, isApproximate: coverage.isApproximate };
}
