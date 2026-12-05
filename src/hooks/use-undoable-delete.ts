/** @file Optimistic delete with an undo toast, shared by expenses and settlements. */
"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ActionResult } from "@/types/api";

interface UndoableDeleteOptions<T, R> {
  remove: (item: T) => Promise<ActionResult<R>>;
  /** Undoes `remove`, given what it returned. */
  restore: (item: T, removed: R) => Promise<ActionResult<unknown>>;
  deletedMessage: string;
}

function without(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  next.delete(id);
  return next;
}

/**
 * Hides an item right away (`hiddenIds`), deletes it, and offers an undo toast. The item shows
 * again if the delete fails or is undone.
 */
export function useUndoableDelete<T extends { id: string }, R>({
  remove,
  restore,
  deletedMessage,
}: UndoableDeleteOptions<T, R>) {
  const tc = useTranslations("common");
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());

  async function deleteItem(item: T) {
    setHiddenIds((prev) => new Set(prev).add(item.id));

    const result = await remove(item);
    if (result.error !== undefined) {
      toast.error(result.error);
      setHiddenIds((prev) => without(prev, item.id));
      return;
    }

    // The toast stays clickable while the restore runs; a second tap must not restore twice.
    let isRestoring = false;
    toast(deletedMessage, {
      action: {
        label: tc("undo"),
        onClick: async () => {
          if (isRestoring) return;
          isRestoring = true;
          const restored = await restore(item, result.data);
          if (restored.error !== undefined) {
            isRestoring = false;
            toast.error(restored.error);
            return;
          }
          setHiddenIds((prev) => without(prev, item.id));
          toast.success(tc("restored"));
        },
      },
      duration: 5000,
    });
  }

  return { hiddenIds, deleteItem };
}
