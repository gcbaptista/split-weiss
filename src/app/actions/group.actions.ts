/**
 * @file Server actions for groups and device identity: create, update, password lock/unlock and
 * "who are you".
 */
"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { rateDatesFor } from "@/lib/currency/converter";
import { fetchRatesMap } from "@/lib/currency/frankfurter";
import { db } from "@/lib/db";
import {
  cleanupDeviceAccessIfDue,
  generateDeviceToken,
  registerDeviceAccess,
} from "@/lib/device-token";
import { getDeviceTokenFromCookies, setDeviceTokenCookie } from "@/lib/device-token-server";
import { toActionErrorMessage } from "@/lib/errors";
import { canAccessGroup, getCurrentMemberId, unlockGroupAccess } from "@/lib/group-access";
import { hashPassword } from "@/lib/password";
import { rememberRecentGroup } from "@/lib/recent-groups";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import {
  addMemberSchema,
  createGroupSchema,
  memberRefSchema,
  updateGroupPasswordSchema,
  updateGroupSchema,
  verifyGroupPasswordSchema,
} from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";

async function ensureDeviceToken(): Promise<string> {
  const existing = await getDeviceTokenFromCookies();
  if (existing) return existing;
  const token = generateDeviceToken();
  await setDeviceTokenCookie(token);
  return token;
}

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

    const old = await db.group.findUnique({
      where: { id: groupId },
      select: { name: true, emoji: true, currency: true },
    });
    const group = await db.group.update({
      where: { id: groupId },
      data,
      select: { id: true, name: true, emoji: true, currency: true },
    });
    const actorId = await getCurrentMemberId(groupId);
    await db.groupAuditLog.create({
      data: {
        groupId,
        actorId,
        action: "GROUP_UPDATED",
        details: {
          from: { name: old?.name, emoji: old?.emoji, currency: old?.currency },
          to: { name: group.name, emoji: group.emoji, currency: group.currency },
        },
      },
    });

    // Pre-fetch rates for the new currency after the response is sent.
    if (old?.currency && group.currency !== old.currency) {
      const newCurrency = group.currency;
      after(async () => {
        try {
          const select = { date: true, currency: true };
          const [expenses, settlements] = await Promise.all([
            db.expense.findMany({ where: { groupId }, select, distinct: ["date", "currency"] }),
            db.settlement.findMany({ where: { groupId }, select, distinct: ["date", "currency"] }),
          ]);
          await fetchRatesMap(
            newCurrency,
            rateDatesFor([...expenses, ...settlements], newCurrency)
          );
        } catch {
          // Best-effort — pages will fetch on demand if this fails
        }
      });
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

    const actorId = await getCurrentMemberId(groupId);

    await db.group.update({
      where: { id: groupId },
      data: { passwordHash },
    });

    // Setting a password signs out every other device; this one keeps its identity.
    if (passwordHash) {
      const deviceToken = await ensureDeviceToken();
      await db.deviceAccess.deleteMany({
        where: { groupId, deviceToken: { not: deviceToken } },
      });
      await trustCurrentDeviceForGroup(groupId); // upsert keeps this device's memberId
    }

    await db.groupAuditLog.create({
      data: {
        groupId,
        actorId,
        action: "GROUP_PASSWORD_CHANGED",
        details: { hasPassword: !!passwordHash },
      },
    });

    revalidateGroupPages(groupId);
    return { data: { success: true } };
  } catch (e) {
    return {
      error: toActionErrorMessage(e, "Couldn't update the password", "updateGroupPassword"),
    };
  }
}

export async function resetIdentity(groupId: string): Promise<ActionResult> {
  const parsed = idSchema.safeParse(groupId);
  if (!parsed.success) return { error: "Couldn't find that group" };
  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const deviceToken = await getDeviceTokenFromCookies();
  if (!deviceToken) return { error: "No device token found" };

  try {
    await db.deviceAccess.update({
      where: { groupId_deviceToken: { groupId, deviceToken } },
      data: { memberId: null },
    });

    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Failed to reset identity", "resetIdentity") };
  }
}

// These create the DeviceAccess row the password check relies on, so a "locked"
// device must be refused. The picker runs as "needs-identity", which is allowed.
export async function identifyAsMember(groupId: string, memberId: string): Promise<ActionResult> {
  const parsed = memberRefSchema.safeParse({ groupId, memberId });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  // Verify the member belongs to this group
  const member = await db.groupMember.findFirst({
    where: { id: memberId, groupId },
    select: { id: true },
  });
  if (!member) return { error: "Member not found in this group" };

  try {
    const deviceToken = await ensureDeviceToken();

    await db.deviceAccess.upsert({
      where: { groupId_deviceToken: { groupId, deviceToken } },
      create: { groupId, deviceToken, memberId },
      update: { memberId },
    });

    await cleanupDeviceAccessIfDue(groupId);

    await rememberRecentGroup(groupId);
    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return { error: toActionErrorMessage(e, "Couldn't pick that person", "identifyAsMember") };
  }
}

export async function addAndIdentifyAsMember(groupId: string, name: string): Promise<ActionResult> {
  const parsed = addMemberSchema.safeParse({ groupId, name });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Validation error" };
  const trimmed = parsed.data.name;

  if (!(await canAccessGroup(groupId))) {
    return { error: "Can't access this group" };
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name: trimmed } },
  });
  if (existing) return { error: "Someone with that name is already in this group" };

  try {
    const member = await db.groupMember.create({
      data: { groupId, name: trimmed },
    });

    const deviceToken = await ensureDeviceToken();

    await db.deviceAccess.upsert({
      where: { groupId_deviceToken: { groupId, deviceToken } },
      create: { groupId, deviceToken, memberId: member.id },
      update: { memberId: member.id },
    });

    await cleanupDeviceAccessIfDue(groupId);

    await rememberRecentGroup(groupId);
    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return {
      error: toActionErrorMessage(e, "Couldn't add you to the group", "addAndIdentifyAsMember"),
    };
  }
}
