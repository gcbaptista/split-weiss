/** @file Data access layer: settlement reads for group pages (history, breakdown). */
import "server-only";

import { db } from "@/lib/db";
import { canAccessGroup } from "@/lib/group-access";
import { memberSelect } from "@/lib/prisma-selects";
import type { SettlementBreakdownClient } from "@/types/database";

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
