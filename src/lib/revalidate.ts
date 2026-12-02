import { revalidatePath } from "next/cache";

/**
 * Revalidate every page under a group (layout mode covers all sub-routes).
 * Called from a server action, the action response also carries the
 * re-rendered current page — clients must not call router.refresh() after.
 */
export function revalidateGroupPages(groupId: string) {
  revalidatePath(`/groups/${groupId}`, "layout");
}
