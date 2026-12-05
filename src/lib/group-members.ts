/** @file Checks that client-supplied member ids belong to a group. */
import "server-only";

import { db } from "@/lib/db";

/** True when every id is a member of `groupId`. Check before writing client-supplied member ids. */
export async function areGroupMembers(groupId: string, memberIds: string[]): Promise<boolean> {
  const unique = [...new Set(memberIds)];
  if (unique.length === 0) return true;
  const count = await db.groupMember.count({ where: { groupId, id: { in: unique } } });
  return count === unique.length;
}
