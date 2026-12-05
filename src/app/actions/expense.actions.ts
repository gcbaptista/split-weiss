/** @file Server actions that create, update and delete expenses, with their audit log entries. */
"use server";

import { buildDelta, buildStateSnapshot } from "@/lib/audit/snapshot";
import { db } from "@/lib/db";
import { toActionErrorMessage } from "@/lib/errors";
import { expenseFields, prepareExpenseWrite, resolveOriginalExpenseId } from "@/lib/expenses/write";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { memberSelect } from "@/lib/prisma-selects";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import { createExpenseSchema } from "@/lib/validations/expense.schema";
import type { ActionResult } from "@/types/api";
import type { ExpenseSnapshot } from "@/types/audit";

type ExpenseRef = { id: string };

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
          snapshot: { action: "CREATED" } satisfies ExpenseSnapshot,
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
  if (!idSchema.safeParse(expenseId).success) return { error: "Expense not found" };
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
  // Never move an expense between groups.
  if (parsed.data.groupId !== existing.groupId) {
    return { error: "Expense not found" };
  }

  try {
    const [prepared, actorId, originalExpenseId] = await Promise.all([
      prepareExpenseWrite(existing.groupId, parsed.data),
      getCurrentMemberId(existing.groupId),
      resolveOriginalExpenseId(expenseId),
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
          originalExpenseId,
          expenseId,
          groupId: existing.groupId,
          actorId,
          action: "UPDATED",
          snapshot: {
            action: "UPDATED",
            delta: buildDelta(existing, existing.splits, updated, updated.splits),
          } satisfies ExpenseSnapshot,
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
  if (!idSchema.safeParse(expenseId).success) return { error: "Expense not found" };
  const expense = await db.expense.findUnique({
    where: { id: expenseId },
    select: { groupId: true, payerId: true },
  });
  if (!expense) return { error: "Expense not found" };

  if (!(await canAccessGroup(expense.groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const [actorId, originalExpenseId] = await Promise.all([
      getCurrentMemberId(expense.groupId),
      resolveOriginalExpenseId(expenseId),
    ]);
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
          originalExpenseId,
          expenseId,
          groupId: expense.groupId,
          actorId,
          action: "DELETED",
          snapshot: {
            action: "DELETED",
            state: buildStateSnapshot(full, full.splits),
          } satisfies ExpenseSnapshot,
        },
      });
      await tx.expense.delete({ where: { id: expenseId } });
      return auditLog.id;
    });
    revalidateGroupPages(expense.groupId);
    return { data: { auditLogId } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to delete expense", "deleteExpense") };
  }
}
