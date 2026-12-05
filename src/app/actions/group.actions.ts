/**
 * @file Server actions for groups: create, update settings, password lock/unlock and recent-group
 * tracking.
 */
"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { rateDatesFor } from "@/lib/currency/converter";
import { fetchRatesMap } from "@/lib/currency/frankfurter";
import { db } from "@/lib/db";
import { registerDeviceAccess } from "@/lib/device-token";
import { ensureDeviceToken } from "@/lib/device-token-server";
import { toActionErrorMessage } from "@/lib/errors";
import { canAccessGroup, getCurrentMemberId, unlockGroupAccess } from "@/lib/group-access";
import { hashPassword } from "@/lib/password";
import { rememberRecentGroup } from "@/lib/recent-groups";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import {
  createGroupSchema,
  updateGroupPasswordSchema,
  updateGroupSchema,
  verifyGroupPasswordSchema,
} from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";

async function trustCurrentDeviceForGroup(groupId: string, memberId?: string) {
  const deviceToken = await ensureDeviceToken();
  await registerDeviceAccess(groupId, deviceToken);
  if (memberId) {
    await db.deviceAccess.update({
      where: { groupId_deviceToken: { groupId, deviceToken } },
      data: { memberId },
    });
  }
}

export async function createGroup(formData: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = createGroupSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  try {
    const { creatorName, password, emoji, name, currency } = parsed.data;
    const passwordHash = password ? await hashPassword(password) : null;
    const group = await db.group.create({
      data: {
        name,
        currency,
        emoji: emoji?.trim() ? emoji.trim() : null,
        passwordHash,
        members: {
          create: {
            name: creatorName.trim(),
          },
        },
      },
      include: { members: { select: { id: true } } },
    });

    // Auto-identify creator on this device
    const creatorMemberId = group.members[0]?.id;
    await trustCurrentDeviceForGroup(group.id, creatorMemberId);

    await rememberRecentGroup(group.id);

    revalidatePath("/");
    revalidatePath("/groups");
    return { data: { id: group.id } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to create group", "createGroup") };
  }
}

/** Warms the rates cache for a group's new currency. Best effort: pages fetch on demand anyway. */
async function prefetchGroupRates(groupId: string, currency: string) {
  try {
    const select = { date: true, currency: true };
    const [expenses, settlements] = await Promise.all([
      db.expense.findMany({ where: { groupId }, select, distinct: ["date", "currency"] }),
      db.settlement.findMany({ where: { groupId }, select, distinct: ["date", "currency"] }),
    ]);
    await fetchRatesMap(currency, rateDatesFor([...expenses, ...settlements], currency));
  } catch {
    // Ignored: the next page load fetches what is missing.
  }
}

export async function updateGroup(
  groupId: string,
  formData: unknown
): Promise<ActionResult<{ id: string }>> {
  const parsed = updateGroupSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    type GroupUpdatePayload = { name?: string; emoji?: string | null; currency?: string };
    const data: GroupUpdatePayload = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if ("emoji" in parsed.data) {
      const raw = parsed.data.emoji;
      data.emoji = typeof raw === "string" && raw.trim() ? raw.trim() : null;
    }
    if (parsed.data.currency !== undefined) data.currency = parsed.data.currency;

    const [old, actorId] = await Promise.all([
      db.group.findUnique({
        where: { id: groupId },
        select: { name: true, emoji: true, currency: true },
      }),
      getCurrentMemberId(groupId),
    ]);
    const group = await db.$transaction(async (tx) => {
      const updated = await tx.group.update({
        where: { id: groupId },
        data,
        select: { id: true, name: true, emoji: true, currency: true },
      });
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "GROUP_UPDATED",
          details: {
            from: { name: old?.name, emoji: old?.emoji, currency: old?.currency },
            to: { name: updated.name, emoji: updated.emoji, currency: updated.currency },
          },
        },
      });
      return updated;
    });

    if (old?.currency && group.currency !== old.currency) {
      after(() => prefetchGroupRates(groupId, group.currency));
    }

    revalidateGroupPages(groupId);
    revalidatePath("/groups");
    return { data: { id: group.id } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to update group", "updateGroup") };
  }
}

export async function unlockGroup(formData: unknown): Promise<ActionResult<{ success: boolean }>> {
  const parsed = verifyGroupPasswordSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  const { groupId, password } = parsed.data;

  try {
    const result = await unlockGroupAccess(groupId, password);

    if (result === "not-found") {
      return { error: "Couldn't find that group" };
    }

    if (result === "no-password") {
      return { error: "This group doesn't have a password" };
    }

    if (result === "wrong-password") {
      return { error: "Wrong password" };
    }

    if (result === "rate-limited") {
      return { error: "Too many wrong attempts. Try again in a few minutes." };
    }

    return { data: { success: true } };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Couldn't check the password", "unlockGroup") };
  }
}

export async function rememberRecentGroupVisit(groupId: string): Promise<void> {
  const parsed = idSchema.safeParse(groupId);
  if (!parsed.success || !(await canAccessGroup(parsed.data))) return;
  await rememberRecentGroup(parsed.data);
}

export async function updateGroupPassword(
  groupId: string,
  formData: unknown
): Promise<ActionResult<{ success: boolean }>> {
  const parsed = updateGroupPasswordSchema.safeParse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  try {
    const { password } = parsed.data;
    const passwordHash = password ? await hashPassword(password) : null;

    const [actorId, deviceToken] = await Promise.all([
      getCurrentMemberId(groupId),
      ensureDeviceToken(),
    ]);

    await db.$transaction(async (tx) => {
      await tx.group.update({ where: { id: groupId }, data: { passwordHash } });
      // Setting a password signs out every other device; this one keeps its identity.
      if (passwordHash) {
        await tx.deviceAccess.deleteMany({
          where: { groupId, deviceToken: { not: deviceToken } },
        });
      }
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId,
          action: "GROUP_PASSWORD_CHANGED",
          details: { hasPassword: !!passwordHash },
        },
      });
    });
    if (passwordHash) await trustCurrentDeviceForGroup(groupId); // upsert keeps its memberId

    revalidateGroupPages(groupId);
    return { data: { success: true } };
  } catch (e) {
    return {
      error: toActionErrorMessage(e, "Couldn't update the password", "updateGroupPassword"),
    };
  }
}
