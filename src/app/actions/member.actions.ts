/** @file Server actions that add, rename and remove group members. */
"use server";

import { actionError, caughtError, validationError } from "@/lib/action-errors";
import { db } from "@/lib/db";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { revalidateGroupPages } from "@/lib/revalidate";
import {
  addMemberSchema,
  memberRefSchema,
  renameMemberSchema,
} from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";

export async function addMember(formData: unknown): Promise<ActionResult> {
  const parsed = addMemberSchema.safeParse(formData);
  if (!parsed.success) return validationError(parsed.error);
  const { groupId, name } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name } },
  });
  if (existing) return actionError("nameTaken");

  try {
    const actorId = await getCurrentMemberId(groupId);
    await db.$transaction(async (tx) => {
      const member = await tx.groupMember.create({
        data: { groupId, name },
        select: { id: true },
      });
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "MEMBER_ADDED",
          details: { memberId: member.id, name },
        },
      });
    });
    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return caughtError(e, "addMemberFailed", "addMember");
  }
}

export async function renameMember(
  groupId: string,
  memberId: string,
  newName: string
): Promise<ActionResult> {
  const parsed = renameMemberSchema.safeParse({ groupId, memberId, name: newName });
  if (!parsed.success) return validationError(parsed.error);
  const trimmed = parsed.data.name;

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name: trimmed } },
  });
  if (existing && existing.id !== memberId) {
    return actionError("nameTaken");
  }

  try {
    const [actorId, old] = await Promise.all([
      getCurrentMemberId(groupId),
      db.groupMember.findUnique({
        where: { groupId_id: { groupId, id: memberId } },
        select: { name: true },
      }),
    ]);
    if (!old) return actionError("memberNotFound");
    await db.$transaction([
      db.groupMember.update({
        where: { groupId_id: { groupId, id: memberId } },
        data: { name: trimmed },
      }),
      db.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "MEMBER_RENAMED",
          details: { memberId, from: old.name, to: trimmed },
        },
      }),
    ]);
    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return caughtError(e, "renameMemberFailed", "renameMember");
  }
}

export async function removeMember(groupId: string, memberId: string): Promise<ActionResult> {
  const parsed = memberRefSchema.safeParse({ groupId, memberId });
  if (!parsed.success) return validationError(parsed.error);

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const memberCount = await tx.groupMember.count({ where: { groupId } });
      if (memberCount <= 1) {
        return { error: "lastMember" } as const;
      }

      const [paidExpenseCount, splitCount, settlementCount] = await Promise.all([
        tx.expense.count({ where: { groupId, payerId: memberId } }),
        tx.expenseSplit.count({ where: { userId: memberId, expense: { groupId } } }),
        tx.settlement.count({
          where: {
            groupId,
            OR: [{ fromUserId: memberId }, { toUserId: memberId }],
          },
        }),
      ]);

      if (paidExpenseCount > 0 || splitCount > 0 || settlementCount > 0) {
        return { error: "memberHasHistory" } as const;
      }

      const member = await tx.groupMember.findUnique({
        where: { groupId_id: { groupId, id: memberId } },
        select: { name: true },
      });
      if (!member) {
        return { error: "memberNotFound" } as const;
      }
      await tx.groupMember.delete({
        where: { groupId_id: { groupId, id: memberId } },
      });
      const actorId = await getCurrentMemberId(groupId);
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "MEMBER_REMOVED",
          details: { memberId, name: member.name },
        },
      });

      return { error: null } as const;
    });

    if (result.error) {
      return actionError(result.error);
    }

    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return caughtError(e, "removeMemberFailed", "removeMember");
  }
}
