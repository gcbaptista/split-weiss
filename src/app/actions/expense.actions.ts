"use server";
import type { Prisma } from "@prisma/client";
import Decimal from "decimal.js";

import { buildDelta, buildStateSnapshot } from "@/lib/audit/snapshot";
import { db } from "@/lib/db";
import { toActionErrorMessage } from "@/lib/errors";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { areGroupMembers } from "@/lib/group-members";
import { memberSelect } from "@/lib/prisma-selects";
import { revalidateGroupPages } from "@/lib/revalidate";
import { calculateLock, calculatePercentage } from "@/lib/splitting";
import { type CreateExpenseInput, createExpenseSchema } from "@/lib/validations/expense.schema";
import type { ActionResult } from "@/types/api";
import type { ExpenseAuditLogEntry } from "@/types/audit";

type ExpenseRef = { id: string };

/** The expense columns a client may set — written explicitly, never spread. */
function expenseFields(data: CreateExpenseInput) {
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
async function prepareExpenseWrite(
  groupId: string,
  data: CreateExpenseInput
): Promise<{ ok: false; error: string } | { ok: true; splitCreates: SplitCreate[] }> {
  const { splits: splitInputs, splitMode, amount, payerId } = data;
  if (!(await areGroupMembers(groupId, [payerId, ...splitInputs.map((s) => s.userId)]))) {
    return { ok: false, error: "Payer and split must be members of this group" };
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

export async function createExpense(formData: unknown): Promise<ActionResult<ExpenseRef>> {
  const parsed = createExpenseSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const { groupId } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const [prepared, actorId] = await Promise.all([
      prepareExpenseWrite(groupId, parsed.data),
      getCurrentMemberId(groupId),
    ]);
    if (!prepared.ok) return { error: prepared.error };
    const expense = await db.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          ...expenseFields(parsed.data),
          groupId,
          splits: { create: prepared.splitCreates },
        },
        select: { id: true, groupId: true },
      });
      await tx.expenseAuditLog.create({
        data: {
          originalExpenseId: created.id,
          expenseId: created.id,
          groupId: created.groupId,
          actorId,
          action: "CREATED",
          snapshot: { action: "CREATED" } as unknown as Prisma.InputJsonValue,
        },
      });
      return created;
    });
    revalidateGroupPages(groupId);
    return { data: { id: expense.id } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to create expense", "createExpense") };
  }
}

export async function updateExpense(
  expenseId: string,
  formData: unknown
): Promise<ActionResult<ExpenseRef>> {
  const parsed = createExpenseSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const existing = await db.expense.findUnique({
    where: { id: expenseId },
    include: {
      splits: { include: { user: { select: memberSelect } } },
      payer: { select: memberSelect },
    },
  });
  if (!existing) return { error: "Expense not found" };

  if (!(await canAccessGroup(existing.groupId))) {
    return { error: "Can't access this group" };
  }
  // An expense can't be moved to another group: the submitted groupId must
  // match, and it is never written.
  if (parsed.data.groupId !== existing.groupId) {
    return { error: "Expense not found" };
  }

  try {
    const [prepared, actorId] = await Promise.all([
      prepareExpenseWrite(existing.groupId, parsed.data),
      getCurrentMemberId(existing.groupId),
    ]);
    if (!prepared.ok) return { error: prepared.error };
    const expense = await db.$transaction(async (tx) => {
      await tx.expenseSplit.deleteMany({ where: { expenseId } });
      const updated = await tx.expense.update({
        where: { id: expenseId },
        data: {
          ...expenseFields(parsed.data),
          splits: { create: prepared.splitCreates },
        },
        include: {
          splits: { include: { user: { select: memberSelect } } },
          payer: { select: memberSelect },
        },
      });
      await tx.expenseAuditLog.create({
        data: {
          originalExpenseId: expenseId,
          expenseId,
          groupId: existing.groupId,
          actorId,
          action: "UPDATED",
          snapshot: {
            action: "UPDATED",
            delta: buildDelta(existing, existing.splits, updated, updated.splits),
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return updated;
    });
    revalidateGroupPages(existing.groupId);
    return { data: { id: expense.id } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to update expense", "updateExpense") };
  }
}

export async function deleteExpense(
  expenseId: string
): Promise<ActionResult<{ auditLogId: string }>> {
  const expense = await db.expense.findUnique({
    where: { id: expenseId },
    select: { groupId: true, payerId: true },
  });
  if (!expense) return { error: "Expense not found" };

  if (!(await canAccessGroup(expense.groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const actorId = await getCurrentMemberId(expense.groupId);
    const auditLogId = await db.$transaction(async (tx) => {
      const full = await tx.expense.findUnique({
        where: { id: expenseId },
        include: {
          splits: { include: { user: { select: memberSelect } } },
          payer: { select: memberSelect },
        },
      });
      if (!full) throw new Error("Expense not found");
      const auditLog = await tx.expenseAuditLog.create({
        data: {
          originalExpenseId: expenseId,
          expenseId,
          groupId: expense.groupId,
          actorId,
          action: "DELETED",
          snapshot: {
            action: "DELETED",
            state: buildStateSnapshot(full, full.splits),
          } as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.expense.delete({ where: { id: expenseId } });
      return auditLog.id;
    });
    revalidateGroupPages(expense.groupId);
    return { data: { auditLogId } };
  } catch (e) {
    console.error("deleteExpense failed", e);
    return { error: "Failed to delete expense" };
  }
}

export async function getExpenseAuditLog(
  expenseId: string
): Promise<ActionResult<ExpenseAuditLogEntry[]>> {
  const firstLog = await db.expenseAuditLog.findFirst({
    where: { originalExpenseId: expenseId },
    select: { groupId: true },
  });
  if (!firstLog) return { data: [] };

  if (!(await canAccessGroup(firstLog.groupId))) {
    return { error: "Can't access this group" };
  }

  const logs = await db.expenseAuditLog.findMany({
    where: { originalExpenseId: expenseId },
    include: { actor: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return { data: logs as unknown as ExpenseAuditLogEntry[] };
}

export async function getMemberAuditLog(
  groupId: string,
  memberId: string
): Promise<ActionResult<ExpenseAuditLogEntry[]>> {
  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const logs = await db.expenseAuditLog.findMany({
    where: { groupId, actorId: memberId },
    include: {
      actor: { select: { id: true, name: true } },
      expense: { select: { title: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return { data: logs as unknown as ExpenseAuditLogEntry[] };
}

export async function revertExpense(auditLogId: string): Promise<ActionResult<ExpenseRef>> {
  const logEntry = await db.expenseAuditLog.findUnique({
    where: { id: auditLogId },
  });
  if (!logEntry) return { error: "Audit entry not found" };

  if (!(await canAccessGroup(logEntry.groupId))) {
    return { error: "Can't access this group" };
  }

  const snapshot = logEntry.snapshot as unknown as
    | { action: "UPDATED"; delta: import("@/types/audit").ExpenseDelta }
    | { action: "DELETED"; state: import("@/types/audit").ExpenseStateSnapshot };

  if (snapshot.action !== "UPDATED" && snapshot.action !== "DELETED") {
    return { error: "Can only revert updates or deletions" };
  }

  try {
    const actorId = await getCurrentMemberId(logEntry.groupId);

    if (snapshot.action === "DELETED") {
      const state = snapshot.state;
      const expense = await db.$transaction(async (tx) => {
        const created = await tx.expense.create({
          data: {
            groupId: logEntry.groupId,
            payerId: state.payerId,
            title: state.title,
            amount: state.amount,
            currency: state.currency,
            splitMode: state.splitMode as "PERCENTAGE" | "LOCK",
            excludeFromBalances: state.excludeFromBalances ?? false,
            date: new Date(state.date),
            splits: {
              create: state.splits.map((s) => ({
                userId: s.userId,
                amount: s.amount,
                isLocked: s.isLocked,
              })),
            },
          },
          include: {
            splits: { include: { user: { select: memberSelect } } },
            payer: { select: memberSelect },
          },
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
            snapshot: { action: "REVERTED", delta: {} } as unknown as Prisma.InputJsonValue,
          },
        });
        return created;
      });
      revalidateGroupPages(logEntry.groupId);
      return { data: { id: expense.id } };
    }

    // UPDATED — apply the `from` side of the delta
    const delta = snapshot.delta;
    const existing = await db.expense.findUnique({
      where: { id: logEntry.originalExpenseId },
      include: {
        splits: { include: { user: { select: memberSelect } } },
        payer: { select: memberSelect },
      },
    });
    if (!existing) return { error: "Expense no longer exists" };

    const expense = await db.$transaction(async (tx) => {
      const updateData: Record<string, unknown> = {};
      if (delta.title) updateData.title = delta.title.from;
      if (delta.amount) updateData.amount = delta.amount.from;
      if (delta.currency) updateData.currency = delta.currency.from;
      if (delta.splitMode) updateData.splitMode = delta.splitMode.from;
      if (delta.excludeFromBalances)
        updateData.excludeFromBalances = delta.excludeFromBalances.from;
      if (delta.date) updateData.date = new Date(delta.date.from);
      if (delta.payerId) {
        updateData.payerId = delta.payerId.from;
      }

      if (delta.splits) {
        await tx.expenseSplit.deleteMany({ where: { expenseId: existing.id } });
        updateData.splits = {
          create: delta.splits.from.map((s) => ({
            userId: s.userId,
            amount: s.amount,
            isLocked: s.isLocked,
          })),
        };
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
          originalExpenseId: existing.id,
          expenseId: existing.id,
          groupId: logEntry.groupId,
          actorId,
          action: "REVERTED",
          snapshot: {
            action: "REVERTED",
            delta: buildDelta(existing, existing.splits, updated, updated.splits),
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return updated;
    });

    revalidateGroupPages(logEntry.groupId);
    return { data: { id: expense.id } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to revert expense", "revertExpense") };
  }
}
