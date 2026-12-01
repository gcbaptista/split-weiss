"use server";

import { db } from "@/lib/db";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { memberSelect } from "@/lib/prisma-selects";
import { revalidateGroupPages } from "@/lib/revalidate";
import { createSettlementSchema } from "@/lib/validations/settlement.schema";
import type { ActionResult } from "@/types/api";
import type { Settlement, SettlementBreakdownClient } from "@/types/database";

export async function createSettlement(formData: unknown): Promise<ActionResult<Settlement>> {
  const parsed = createSettlementSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const { groupId, date, ...rest } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const actorId = await getCurrentMemberId(groupId);
    const settlement = await db.$transaction(async (tx) => {
      const created = await tx.settlement.create({
        data: { ...rest, groupId, date: new Date(date) },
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
    return { data: settlement };
  } catch (e) {
    console.error("createSettlement failed", e);
    return { error: "Failed to record settlement" };
  }
}

export async function deleteSettlement(settlementId: string): Promise<ActionResult<Settlement>> {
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
    return { data: settlement };
  } catch (e) {
    console.error("deleteSettlement failed", e);
    return { error: "Failed to delete settlement" };
  }
}

export async function getGroupSettlements(groupId: string) {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  return db.settlement.findMany({
    where: { groupId },
    include: {
      fromUser: { select: memberSelect },
      toUser: { select: memberSelect },
    },
    orderBy: { date: "desc" },
  });
}

export async function getGroupSettlementHistory(groupId: string) {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  return db.settlement.findMany({
    where: { groupId },
    select: {
      id: true,
      fromUserId: true,
      toUserId: true,
      amount: true,
      currency: true,
      date: true,
      note: true,
    },
    orderBy: { date: "desc" },
  });
}

export async function getGroupSettlementsForBreakdown(
  groupId: string
): Promise<SettlementBreakdownClient[]> {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  const settlements = await db.settlement.findMany({
    where: { groupId },
    select: {
      id: true,
      fromUserId: true,
      toUserId: true,
      amount: true,
      currency: true,
      date: true,
      fromUser: { select: memberSelect },
      toUser: { select: memberSelect },
    },
    orderBy: { date: "desc" },
  });

  return settlements.map((settlement) => ({
    ...settlement,
    amount: settlement.amount.toString(),
  }));
}
