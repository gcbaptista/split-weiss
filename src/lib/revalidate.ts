/** @file Revalidation of all pages of a group after a mutation. */
import { revalidatePath } from "next/cache";

/**
 * Revalidates every page of the group. From a server action, the response also
 * carries the refreshed page.
 */
export function revalidateGroupPages(groupId: string) {
  revalidatePath(`/groups/${groupId}`, "layout");
}
