/** @file Server actions for "who are you": pick, create or forget this device's group member. */
"use server";
import { db } from "@/lib/db";
import { cleanupDeviceAccessIfDue } from "@/lib/device-token";
import { ensureDeviceToken, getDeviceTokenFromCookies } from "@/lib/device-token-server";
import { toActionErrorMessage } from "@/lib/errors";
import { canAccessGroup } from "@/lib/group-access";
import { rememberRecentGroup } from "@/lib/recent-groups";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import { addMemberSchema, memberRefSchema } from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";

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
    select: { id: true },
  });
  if (existing) return { error: "Someone with that name is already in this group" };

  try {
    const deviceToken = await ensureDeviceToken();
    await db.$transaction(async (tx) => {
      const member = await tx.groupMember.create({
        data: { groupId, name: trimmed },
        select: { id: true },
      });
      await tx.groupAuditLog.create({
        data: {
          groupId,
          actorId: member.id,
          action: "MEMBER_ADDED",
          details: { memberId: member.id, name: trimmed },
        },
      });
      await tx.deviceAccess.upsert({
        where: { groupId_deviceToken: { groupId, deviceToken } },
        create: { groupId, deviceToken, memberId: member.id },
        update: { memberId: member.id },
      });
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
