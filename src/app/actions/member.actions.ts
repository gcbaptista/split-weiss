/** @file Server actions that add, rename and remove group members. */
"use server";

import { db } from "@/lib/db";
import { toActionErrorMessage } from "@/lib/errors";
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
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const { groupId, name } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name } },
  });
  if (existing) return { error: "Someone with that name is already in this group" };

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
    return { error: toActionErrorMessage(e, "Couldn't add them", "addMember") };
  }
}

export async function renameMember(
  groupId: string,
  memberId: string,
  newName: string
): Promise<ActionResult> {
  const parsed = renameMemberSchema.safeParse({ groupId, memberId, name: newName });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const trimmed = parsed.data.name;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name: trimmed } },
  });
  if (existing && existing.id !== memberId) {
    return { error: "Someone with that name is already in this group" };
  }

  try {
    const [actorId, old] = await Promise.all([
      getCurrentMemberId(groupId),
      db.groupMember.findUnique({
        where: { groupId_id: { groupId, id: memberId } },
        select: { name: true },
      }),
    ]);
    if (!old) return { error: "Member not found in this group" };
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
    return { error: toActionErrorMessage(e, "Couldn't rename them", "renameMember") };
  }
}

export async function removeMember(groupId: string, memberId: string): Promise<ActionResult> {
  const parsed = memberRefSchema.safeParse({ groupId, memberId });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const memberCount = await tx.groupMember.count({ where: { groupId } });
      if (memberCount <= 1) {
        return { error: "A group needs at least one person" } as const;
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
        return {
          error:
            "Can't remove this person because they appear in this group's expenses or settlements. Delete or reassign their history first.",
        } as const;
      }

      const member = await tx.groupMember.findUnique({
        where: { groupId_id: { groupId, id: memberId } },
        select: { name: true },
      });
      if (!member) {
        return { error: "Member not found in this group" } as const;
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
      return { error: result.error };
    }

    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Couldn't remove them", "removeMember") };
  }
}
