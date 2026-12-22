/** @file Server actions for "who are you": pick, create or forget this device's group member. */
"use server";
import { actionError, caughtError, validationError } from "@/lib/action-errors";
import { db } from "@/lib/db";
import { cleanupDeviceAccessIfDue } from "@/lib/device-token";
import { ensureDeviceToken, getDeviceTokenFromCookies } from "@/lib/device-token-server";
import { canAccessGroup } from "@/lib/group-access";
import { rememberRecentGroup } from "@/lib/recent-groups";
import { revalidateGroupPages } from "@/lib/revalidate";
import { idSchema } from "@/lib/validations/common";
import { addMemberSchema, memberRefSchema } from "@/lib/validations/group.schema";
import type { ActionResult } from "@/types/api";

export async function resetIdentity(groupId: string): Promise<ActionResult> {
  const parsed = idSchema.safeParse(groupId);
  if (!parsed.success) return actionError("groupNotFound");
  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  const deviceToken = await getDeviceTokenFromCookies();
  if (!deviceToken) return actionError("deviceNotIdentified");

  try {
    await db.deviceAccess.update({
      where: { groupId_deviceToken: { groupId, deviceToken } },
      data: { memberId: null },
    });

    revalidateGroupPages(groupId);
    return { data: undefined };
  } catch (e) {
    return caughtError(e, "resetIdentityFailed", "resetIdentity");
  }
}

// These create the DeviceAccess row the password check relies on, so a "locked"
// device must be refused. The picker runs as "needs-identity", which is allowed.
export async function identifyAsMember(groupId: string, memberId: string): Promise<ActionResult> {
  const parsed = memberRefSchema.safeParse({ groupId, memberId });
  if (!parsed.success) return validationError(parsed.error);

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  // Verify the member belongs to this group
  const member = await db.groupMember.findFirst({
    where: { id: memberId, groupId },
    select: { id: true },
  });
  if (!member) return actionError("memberNotFound");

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
    return caughtError(e, "identifyFailed", "identifyAsMember");
  }
}

export async function addAndIdentifyAsMember(groupId: string, name: string): Promise<ActionResult> {
  const parsed = addMemberSchema.safeParse({ groupId, name });
  if (!parsed.success) return validationError(parsed.error);
  const trimmed = parsed.data.name;

  if (!(await canAccessGroup(groupId))) {
    return actionError("noGroupAccess");
  }

  const existing = await db.groupMember.findUnique({
    where: { groupId_name: { groupId, name: trimmed } },
    select: { id: true },
  });
  if (existing) return actionError("nameTaken");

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
    return caughtError(e, "joinFailed", "addAndIdentifyAsMember");
  }
}
