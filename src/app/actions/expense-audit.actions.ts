/**
 * @file Server actions for expense history: read an expense's or a member's audit log and revert an
 * entry.
 */
"use server";

import { actionError, caughtError, validationError } from "@/lib/action-errors";
import { auditLogSelect, toAuditEntries } from "@/lib/audit/expense-history";
import { restoreDeletedExpense, revertExpenseUpdate } from "@/lib/audit/revert";
import { expenseSnapshotSchema } from "@/lib/audit/snapshot-schema";
import { db } from "@/lib/db";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import { memberRefSchema } from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";
import type { ExpenseAuditLogEntry } from "@/types/audit";

export async function getExpenseAuditLog(
  expenseId: string
): Promise<ActionResult<ExpenseAuditLogEntry[]>> {
  if (!idSchema.safeParse(expenseId).success) return { data: [] };
  // Match either id: a restored expense has a new one (see resolveOriginalExpenseId).
  const firstLog = await db.expenseAuditLog.findFirst({
    where: { OR: [{ originalExpenseId: expenseId }, { expenseId }] },
    select: { groupId: true, originalExpenseId: true },
  });
  if (!firstLog) return { data: [] };

  if (!(await canAccessGroup(firstLog.groupId))) {
    return actionError("noGroupAccess");
  }

  const logs = await db.expenseAuditLog.findMany({
    where: { originalExpenseId: firstLog.originalExpenseId },
    select: auditLogSelect,
    orderBy: { createdAt: "desc" },
  });
  return { data: toAuditEntries(logs) };
}

export async function getMemberAuditLog(
  groupId: string,
  memberId: string
): Promise<ActionResult<ExpenseAuditLogEntry[]>> {
  const parsed = memberRefSchema.safeParse({ groupId, memberId });
  if (!parsed.success) return validationError(parsed.error);

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  const logs = await db.expenseAuditLog.findMany({
    where: { groupId, actorId: memberId },
    select: { ...auditLogSelect, expense: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });

  return { data: toAuditEntries(logs) };
}

export async function revertExpense(auditLogId: string): Promise<ActionResult<{ id: string }>> {
  if (!idSchema.safeParse(auditLogId).success) return actionError("historyEntryNotFound");
  const logEntry = await db.expenseAuditLog.findUnique({
    where: { id: auditLogId },
    select: { groupId: true, originalExpenseId: true, expenseId: true, snapshot: true },
  });
  if (!logEntry) return actionError("historyEntryNotFound");

  if (!(await canAccessGroup(logEntry.groupId))) {
    return actionError("noGroupAccess");
  }

  const parsedSnapshot = expenseSnapshotSchema.safeParse(logEntry.snapshot);
  if (!parsedSnapshot.success) return actionError("changeNotRevertible");
  const snapshot = parsedSnapshot.data;
  if (snapshot.action !== "UPDATED" && snapshot.action !== "DELETED") {
    return actionError("revertUnsupportedAction");
  }

  try {
    const actorId = await getCurrentMemberId(logEntry.groupId);
    const id =
      snapshot.action === "DELETED"
        ? await restoreDeletedExpense(logEntry, snapshot.state, actorId)
        : await revertExpenseUpdate(logEntry, snapshot.delta, actorId);
    revalidateGroupPages(logEntry.groupId);
    return { data: { id } };
  } catch (e) {
    return caughtError(e, "revertExpenseFailed", "revertExpense");
  }
}
