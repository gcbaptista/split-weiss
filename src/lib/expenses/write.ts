/**
 * @file Server-side preparation of expense writes: the columns a client may set, and splits
 * recomputed from the submitted inputs.
 */
import "server-only";

import Decimal from "decimal.js";

import { db } from "@/lib/db";
import type { ErrorKey } from "@/lib/errors";
import { areGroupMembers } from "@/lib/group-members";
import { calculateLock, calculatePercentage } from "@/lib/splitting";
import type { CreateExpenseInput } from "@/lib/validations/expense.schema";

/** The expense columns a client may set. */
export function expenseFields(data: CreateExpenseInput) {
  return {
    title: data.title,
    amount: data.amount,
    currency: data.currency,
    splitMode: data.splitMode,
    excludeFromBalances: data.excludeFromBalances,
    payerId: data.payerId,
    date: new Date(data.date),
  };
}

/**
 * The id that groups an expense's audit history. It differs from the current
 * id once a deleted expense has been restored (restoring creates a new row).
 */
export async function resolveOriginalExpenseId(expenseId: string): Promise<string> {
  const linked = await db.expenseAuditLog.findFirst({
    where: { expenseId },
    select: { originalExpenseId: true },
  });
  return linked?.originalExpenseId ?? expenseId;
}

type SplitCreate = {
  userId: string;
  amount: string;
  percentage: string | null;
  isLocked: boolean;
};

/**
 * Validates that the payer and every split user belong to the group, then
 * recomputes the split server-side from the submitted inputs.
 */
export async function prepareExpenseWrite(
  groupId: string,
  data: CreateExpenseInput
): Promise<{ ok: false; error: ErrorKey } | { ok: true; splitCreates: SplitCreate[] }> {
  const { splits: splitInputs, splitMode, amount, payerId } = data;
  if (!(await areGroupMembers(groupId, [payerId, ...splitInputs.map((s) => s.userId)]))) {
    return { ok: false, error: "expenseNotMembers" };
  }
  const total = new Decimal(amount);
  const mappedInputs = splitInputs.map((s) => ({ ...s, isLocked: s.isLocked ?? false }));
  const splitResults =
    splitMode === "PERCENTAGE"
      ? calculatePercentage(total, mappedInputs)
      : calculateLock(total, mappedInputs);
  return {
    ok: true,
    splitCreates: splitResults.map((s) => ({
      userId: s.userId,
      amount: s.amount.toString(),
      percentage: s.percentage?.toString() ?? null,
      isLocked: s.isLocked,
    })),
  };
}
