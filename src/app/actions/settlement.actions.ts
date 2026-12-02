"use server";

import { db } from "@/lib/db";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { areGroupMembers } from "@/lib/group-members";
import { revalidateGroupPages } from "@/lib/revalidate";
import { createSettlementSchema } from "@/lib/validations/settlement.schema";
import type { ActionResult } from "@/types/api";

export async function createSettlement(formData: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = createSettlementSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const { groupId, date, ...rest } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }
  if (!(await areGroupMembers(groupId, [rest.fromUserId, rest.toUserId]))) {
    return { error: "Both people must be members of this group" };
  }

  try {
    const actorId = await getCurrentMemberId(groupId);
    const settlement = await db.$transaction(async (tx) => {
      const created = await tx.settlement.create({
        data: {
          groupId,
          fromUserId: rest.fromUserId,
          toUserId: rest.toUserId,
          amount: rest.amount,
          currency: rest.currency,
          note: rest.note,
          date: new Date(date),
        },
        select: { id: true },
      });
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "SETTLEMENT_CREATED",
          details: {
            settlementId: created.id,
            fromUserId: rest.fromUserId,
            toUserId: rest.toUserId,
            amount: rest.amount,
            currency: rest.currency,
          },
        },
      });
      return created;
    });
    revalidateGroupPages(groupId);
    return { data: { id: settlement.id } };
  } catch (e) {
    console.error("createSettlement failed", e);
    return { error: "Failed to record settlement" };
  }
}

export async function deleteSettlement(
  settlementId: string
): Promise<ActionResult<{ id: string }>> {
  const settlement = await db.settlement.findUnique({ where: { id: settlementId } });
  if (!settlement) return { error: "Settlement not found" };

  if (!(await canAccessGroup(settlement.groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const actorId = await getCurrentMemberId(settlement.groupId);
    await db.$transaction(async (tx) => {
      await tx.settlement.delete({ where: { id: settlementId } });
      await tx.groupAuditLog.create({
        data: {
          groupId: settlement.groupId,
          actorId,
          action: "SETTLEMENT_DELETED",
          details: {
            settlementId: settlement.id,
            fromUserId: settlement.fromUserId,
            toUserId: settlement.toUserId,
            amount: settlement.amount.toString(),
            currency: settlement.currency,
          },
        },
      });
    });
    revalidateGroupPages(settlement.groupId);
    return { data: { id: settlement.id } };
  } catch (e) {
    console.error("deleteSettlement failed", e);
    return { error: "Failed to delete settlement" };
  }
}
