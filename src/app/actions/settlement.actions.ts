/** @file Server actions that record and delete settlements (payments between members). */
"use server";

import { actionError, caughtError, validationError } from "@/lib/action-errors";
import { db } from "@/lib/db";
import { canAccessGroup, getCurrentMemberId } from "@/lib/group-access";
import { areGroupMembers } from "@/lib/group-members";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import { createSettlementSchema } from "@/lib/validations/settlement.schema";
import type { ActionResult } from "@/types/api";

export async function createSettlement(formData: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = createSettlementSchema.safeParse(formData);
  if (!parsed.success) return validationError(parsed.error);
  const { groupId, fromUserId, toUserId, amount, currency, note, date } = parsed.data;

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }
  if (!(await areGroupMembers(groupId, [fromUserId, toUserId]))) {
    return actionError("settlementNotMembers");
  }

  try {
    const actorId = await getCurrentMemberId(groupId);
    const settlement = await db.$transaction(async (tx) => {
      const created = await tx.settlement.create({
        data: {
          groupId,
          fromUserId,
          toUserId,
          amount,
          currency,
          note: note ?? null,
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
            fromUserId,
            toUserId,
            amount,
            currency,
          },
        },
      });
      return created;
    });
    revalidateGroupPages(groupId);
    return { data: { id: settlement.id } };
  } catch (e) {
    return caughtError(e, "createSettlementFailed", "createSettlement");
  }
}

export async function deleteSettlement(
  settlementId: string
): Promise<ActionResult<{ id: string }>> {
  const parsed = idSchema.safeParse(settlementId);
  if (!parsed.success) return actionError("settlementNotFound");

  const settlement = await db.settlement.findUnique({ where: { id: parsed.data } });
  if (!settlement) return actionError("settlementNotFound");

  if (!(await canAccessGroup(settlement.groupId))) {
    return actionError("noGroupAccess");
  }

  try {
    const actorId = await getCurrentMemberId(settlement.groupId);
    await db.$transaction(async (tx) => {
      await tx.settlement.delete({ where: { id: settlement.id } });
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
    return caughtError(e, "deleteSettlementFailed", "deleteSettlement");
  }
}
