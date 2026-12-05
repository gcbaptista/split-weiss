/**
 * @file Reading the expense audit log: the columns sent to the browser and parsing of stored
 * snapshots.
 */
import "server-only";

import type { Prisma } from "@prisma/client";

import { expenseSnapshotSchema } from "@/lib/audit/snapshot-schema";
import type { ExpenseAuditLogEntry } from "@/types/audit";

export const auditLogSelect = {
  id: true,
  originalExpenseId: true,
  expenseId: true,
  groupId: true,
  action: true,
  snapshot: true,
  createdAt: true,
  actor: { select: { id: true, name: true } },
} satisfies Prisma.ExpenseAuditLogSelect;

export type AuditLogRow = Prisma.ExpenseAuditLogGetPayload<{ select: typeof auditLogSelect }> & {
  expense?: { title: string } | null;
};

/** Entries whose snapshot doesn't parse are left out rather than failing the whole history. */
export function toAuditEntries(rows: AuditLogRow[]): ExpenseAuditLogEntry[] {
  return rows.flatMap((row) => {
    const snapshot = expenseSnapshotSchema.safeParse(row.snapshot);
    if (!snapshot.success) {
      console.warn(`Unreadable snapshot in expense audit log ${row.id}`);
      return [];
    }
    return [
      {
        id: row.id,
        originalExpenseId: row.originalExpenseId,
        expenseId: row.expenseId,
        groupId: row.groupId,
        action: row.action,
        snapshot: snapshot.data,
        createdAt: row.createdAt,
        actor: row.actor,
        ...(row.expense !== undefined && { expense: row.expense }),
      },
    ];
  });
}
