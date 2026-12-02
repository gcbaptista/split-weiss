import "server-only";

import { db } from "@/lib/db";

/**
 * True when every id is a member of `groupId`. Server actions must check this
 * before writing member ids from the client (payer, split users, settlement
 * parties), otherwise a request could reference members of another group.
 */
export async function areGroupMembers(groupId: string, memberIds: string[]): Promise<boolean> {
  const unique = [...new Set(memberIds)];
  if (unique.length === 0) return true;
  const count = await db.groupMember.count({ where: { groupId, id: { in: unique } } });
  return count === unique.length;
}
