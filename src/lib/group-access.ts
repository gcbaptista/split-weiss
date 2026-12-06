/**
 * @file Per-request access checks for a group: this device's access row, current member and
 * password lock.
 */
import "server-only";

import { createHash } from "crypto";
import { headers } from "next/headers";
import { cache } from "react";

import { db } from "@/lib/db";
import {
  cleanupDeviceAccessIfDue,
  generateDeviceToken,
  registerDeviceAccess,
  touchDeviceAccessIfDue,
} from "@/lib/device-token";
import { getDeviceTokenFromCookies, setDeviceTokenCookie } from "@/lib/device-token-server";
import { verifyPassword } from "@/lib/password";
import { memberSelect } from "@/lib/prisma-selects";
import { getRecentGroupIds, rememberRecentGroup } from "@/lib/recent-groups";
import type { GroupWithMembers } from "@/types/database";

type GroupRequestAccess =
  | { status: "not-found" }
  | { status: "locked" }
  | { status: "needs-identity"; group: GroupWithMembers }
  | { status: "authorized"; group: GroupWithMembers; currentMemberId: string };

type GroupAccessStatus = "not-found" | "locked" | "needs-identity" | "authorized";

/**
 * This device's DeviceAccess row for the group, or null. Cached per request so
 * the access check, the password check and getCurrentMemberId() all share one
 * round-trip.
 */
const getDeviceAccess = cache(async (groupId: string) => {
  const deviceToken = await getDeviceTokenFromCookies();
  if (!deviceToken) return null;
  return db.deviceAccess.findUnique({
    where: { groupId_deviceToken: { groupId, deviceToken } },
    select: { id: true, memberId: true, lastUsedAt: true },
  });
});

/** Get the current member ID for this device+group, or null */
export const getCurrentMemberId = cache(async (groupId: string): Promise<string | null> => {
  const access = await getDeviceAccess(groupId);
  return access?.memberId ?? null;
});

const getGroupAccessStatus = cache(async (groupId: string): Promise<GroupAccessStatus> => {
  const [group, access] = await Promise.all([
    db.group.findUnique({
      where: { id: groupId },
      select: { id: true, passwordHash: true },
    }),
    getDeviceAccess(groupId),
  ]);

  if (!group) return "not-found";

  // If password-protected, the device must have been granted access
  if (group.passwordHash) {
    if (!access) return "locked";
    touchDeviceAccessIfDue(access);
  }

  // Check if device has identified as a member
  if (access?.memberId) return "authorized";

  return "needs-identity";
});

export const canAccessGroup = cache(async (groupId: string): Promise<boolean> => {
  const status = await getGroupAccessStatus(groupId);
  return status === "authorized" || status === "needs-identity";
});

export const getGroupRequestAccess = cache(async (groupId: string): Promise<GroupRequestAccess> => {
  const [status, groupRow] = await Promise.all([
    getGroupAccessStatus(groupId),
    db.group.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        name: true,
        emoji: true,
        currency: true,
        passwordHash: true,
        members: {
          select: memberSelect,
          orderBy: { joinedAt: "asc" },
        },
      },
    }),
  ]);

  if (status === "not-found") return { status };
  if (status === "locked") return { status };

  if (!groupRow) return { status: "not-found" };
  const { passwordHash, ...rest } = groupRow;
  const group: GroupWithMembers = { ...rest, hasPassword: passwordHash !== null };

  if (status === "needs-identity") {
    return { status: "needs-identity", group };
  }

  const currentMemberId = await getCurrentMemberId(groupId);
  return { status: "authorized", group, currentMemberId: currentMemberId! };
});

export const getAuthorizedGroup = cache(async (groupId: string) => {
  const access = await getGroupRequestAccess(groupId);
  return access.status === "authorized" ? access.group : null;
});

export async function getRecentAccessibleGroups() {
  const recentGroupIds = await getRecentGroupIds();
  if (recentGroupIds.length === 0) return [];

  const deviceToken = await getDeviceTokenFromCookies();
  const groups = await db.group.findMany({
    where: {
      id: { in: recentGroupIds },
      OR: deviceToken
        ? [{ passwordHash: null }, { deviceAccess: { some: { deviceToken } } }]
        : [{ passwordHash: null }],
    },
    select: {
      id: true,
      name: true,
      emoji: true,
      currency: true,
      _count: { select: { members: true, expenses: true } },
    },
  });

  const groupMap = new Map(groups.map((group) => [group.id, group]));

  return recentGroupIds
    .map((groupId) => groupMap.get(groupId))
    .filter((group): group is NonNullable<typeof group> => group !== undefined);
}

// Per client, so one person guessing doesn't lock everyone else out; per group, a higher cap
// bounds guessing spread over many clients.
const UNLOCK_MAX_FAILURES_PER_CLIENT = 10;
const UNLOCK_MAX_FAILURES_PER_GROUP = 50;
const UNLOCK_WINDOW_MS = 15 * 60 * 1000;

/** Identifies the client by a hash of its IP (salted per group), so no IP is stored. */
async function unlockClientKey(groupId: string): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`${groupId}:${ip}`).digest("hex").slice(0, 32);
}

export async function unlockGroupAccess(
  groupId: string,
  password: string
): Promise<"ok" | "not-found" | "no-password" | "wrong-password" | "rate-limited"> {
  const clientKey = await unlockClientKey(groupId);
  const recentFailures = {
    groupId,
    action: "UNLOCK_FAILED" as const,
    createdAt: { gte: new Date(Date.now() - UNLOCK_WINDOW_MS) },
  };
  const [group, groupFailures, clientFailures] = await Promise.all([
    db.group.findUnique({
      where: { id: groupId },
      select: { passwordHash: true },
    }),
    db.groupAuditLog.count({ where: recentFailures }),
    db.groupAuditLog.count({
      where: { ...recentFailures, details: { path: ["client"], equals: clientKey } },
    }),
  ]);

  if (!group) return "not-found";
  if (!group.passwordHash) return "no-password";
  if (
    clientFailures >= UNLOCK_MAX_FAILURES_PER_CLIENT ||
    groupFailures >= UNLOCK_MAX_FAILURES_PER_GROUP
  ) {
    return "rate-limited";
  }

  const isValid = await verifyPassword(password, group.passwordHash);
  if (!isValid) {
    await db.groupAuditLog.create({
      data: { groupId, action: "UNLOCK_FAILED", details: { client: clientKey } },
    });
    return "wrong-password";
  }

  const deviceToken = (await getDeviceTokenFromCookies()) ?? generateDeviceToken();

  await registerDeviceAccess(groupId, deviceToken);
  await cleanupDeviceAccessIfDue(groupId);
  await setDeviceTokenCookie(deviceToken);
  await rememberRecentGroup(groupId);

  return "ok";
}
