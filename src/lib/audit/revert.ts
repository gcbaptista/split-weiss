/**
 * @file Undoing an expense change from its audit entry: restoring a deletion or reverting an
 * update.
 */
import "server-only";

import type { Prisma } from "@prisma/client";
import Decimal from "decimal.js";

import { buildDelta } from "@/lib/audit/snapshot";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { areGroupMembers } from "@/lib/group-members";
import { memberSelect } from "@/lib/prisma-selects";
import type {
  ExpenseDelta,
  ExpenseSnapshot,
  ExpenseSplitSnapshot,
  ExpenseStateSnapshot,
} from "@/types/audit";

interface RevertedEntry {
  groupId: string;
  originalExpenseId: string;
  expenseId: string | null;
}

function splitFromSnapshot(s: ExpenseSplitSnapshot) {
  return {
    userId: s.userId,
    amount: s.amount,
    percentage: s.percentage ?? null,
    isLocked: s.isLocked,
  };
}

/**
 * Recreates a deleted expense (as a new row) and links its history to it. Refused if it was
 * already restored or someone in it has left the group. Returns the new expense id.
 */
export async function restoreDeletedExpense(
  logEntry: RevertedEntry,
  state: ExpenseStateSnapshot,
  actorId: string | null
): Promise<string> {
  if (
    !(await areGroupMembers(logEntry.groupId, [
      state.payerId,
      ...state.splits.map((s) => s.userId),
    ]))
  ) {
    throw new UserFacingError("Can't restore: someone in this expense is no longer in the group");
  }
  const expense = await db.$transaction(async (tx) => {
    // Restoring links every audit entry to the new expense, so a linked
    // entry means it was already restored (e.g. a double-clicked undo).
    const alreadyRestored = await tx.expenseAuditLog.findFirst({
      where: { originalExpenseId: logEntry.originalExpenseId, expenseId: { not: null } },
      select: { id: true },
    });
    if (alreadyRestored) throw new UserFacingError("This expense was already restored");

    const created = await tx.expense.create({
      data: {
        groupId: logEntry.groupId,
        payerId: state.payerId,
        title: state.title,
        amount: state.amount,
        currency: state.currency,
        splitMode: state.splitMode,
        excludeFromBalances: state.excludeFromBalances ?? false,
        date: new Date(state.date),
        splits: { create: state.splits.map(splitFromSnapshot) },
      },
      select: { id: true },
    });
    // Link old audit entries to the new expense
    await tx.expenseAuditLog.updateMany({
      where: { originalExpenseId: logEntry.originalExpenseId },
      data: { expenseId: created.id },
    });
    await tx.expenseAuditLog.create({
      data: {
        originalExpenseId: logEntry.originalExpenseId,
        expenseId: created.id,
        groupId: logEntry.groupId,
        actorId,
        action: "REVERTED",
        snapshot: { action: "REVERTED", delta: {} } satisfies ExpenseSnapshot,
      },
    });
    return created;
  });
  return expense.id;
}

/**
 * Applies the `from` side of an update. Refused when later edits make the result inconsistent
 * (splits ≠ amount) or someone in it has left the group. Returns the expense id.
 */
export async function revertExpenseUpdate(
  logEntry: RevertedEntry,
  delta: ExpenseDelta,
  actorId: string | null
): Promise<string> {
  const existing = await db.expense.findFirst({
    where: { id: logEntry.expenseId ?? logEntry.originalExpenseId, groupId: logEntry.groupId },
    include: {
      splits: { include: { user: { select: memberSelect } } },
      payer: { select: memberSelect },
    },
  });
  if (!existing) throw new UserFacingError("Expense no longer exists");

  // Later edits can make an old delta inconsistent with the current row.
  const finalAmount = new Decimal(delta.amount?.from ?? existing.amount.toString());
  const finalSplits = delta.splits
    ? delta.splits.from.map((s) => ({ userId: s.userId, amount: s.amount }))
    : existing.splits.map((s) => ({ userId: s.userId, amount: s.amount.toString() }));
  const splitSum = finalSplits.reduce((sum, s) => sum.plus(s.amount), new Decimal(0));
  if (!splitSum.equals(finalAmount)) {
    throw new UserFacingError("Can't revert this change because the expense was edited afterwards");
  }
  const finalPayerId = delta.payerId?.from ?? existing.payerId;
  if (
    !(await areGroupMembers(logEntry.groupId, [finalPayerId, ...finalSplits.map((s) => s.userId)]))
  ) {
    throw new UserFacingError("Can't revert: someone in this change is no longer in the group");
  }

  const expense = await db.$transaction(async (tx) => {
    const updateData: Prisma.ExpenseUncheckedUpdateInput = {};
    if (delta.title) updateData.title = delta.title.from;
    if (delta.amount) updateData.amount = delta.amount.from;
    if (delta.currency) updateData.currency = delta.currency.from;
    if (delta.splitMode) updateData.splitMode = delta.splitMode.from;
    if (delta.excludeFromBalances) updateData.excludeFromBalances = delta.excludeFromBalances.from;
    if (delta.date) updateData.date = new Date(delta.date.from);
    if (delta.payerId) updateData.payerId = delta.payerId.from;

    if (delta.splits) {
      await tx.expenseSplit.deleteMany({ where: { expenseId: existing.id } });
      updateData.splits = { create: delta.splits.from.map(splitFromSnapshot) };
    }

    const updated = await tx.expense.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        splits: { include: { user: { select: memberSelect } } },
        payer: { select: memberSelect },
      },
    });

    await tx.expenseAuditLog.create({
      data: {
        originalExpenseId: logEntry.originalExpenseId,
        expenseId: existing.id,
        groupId: logEntry.groupId,
        actorId,
        action: "REVERTED",
        snapshot: {
          action: "REVERTED",
          delta: buildDelta(existing, existing.splits, updated, updated.splits),
        } satisfies ExpenseSnapshot,
      },
    });
    return updated;
  });
  return expense.id;
}
