/**
 * @file Server actions for expense history: read an expense's or a member's audit log and revert an
 * entry.
 */
"use server";

import { auditLogSelect, toAuditEntries } from "@/lib/audit/expense-history";
import { restoreDeletedExpense, revertExpenseUpdate } from "@/lib/audit/revert";
import { expenseSnapshotSchema } from "@/lib/audit/snapshot-schema";
import { db } from "@/lib/db";
import { toActionErrorMessage } from "@/lib/errors";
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
    return { error: "Can't access this group" };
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
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const logs = await db.expenseAuditLog.findMany({
    where: { groupId, actorId: memberId },
    select: { ...auditLogSelect, expense: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });

  return { data: toAuditEntries(logs) };
}

export async function revertExpense(auditLogId: string): Promise<ActionResult<{ id: string }>> {
  if (!idSchema.safeParse(auditLogId).success) return { error: "Audit entry not found" };
  const logEntry = await db.expenseAuditLog.findUnique({
    where: { id: auditLogId },
    select: { groupId: true, originalExpenseId: true, expenseId: true, snapshot: true },
  });
  if (!logEntry) return { error: "Audit entry not found" };

  if (!(await canAccessGroup(logEntry.groupId))) {
    return { error: "Can't access this group" };
  }

  const parsedSnapshot = expenseSnapshotSchema.safeParse(logEntry.snapshot);
  if (!parsedSnapshot.success) return { error: "This change can't be reverted" };
  const snapshot = parsedSnapshot.data;
  if (snapshot.action !== "UPDATED" && snapshot.action !== "DELETED") {
    return { error: "Can only revert updates or deletions" };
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
    return { error: toActionErrorMessage(e, "Failed to revert expense", "revertExpense") };
  }
}
