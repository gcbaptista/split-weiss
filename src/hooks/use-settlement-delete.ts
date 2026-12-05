"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { createSettlement, deleteSettlement } from "@/app/actions/settlement.actions";
import type { SettlementHistoryClient } from "@/types/database";

function without(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  next.delete(id);
  return next;
}

/**
 * Deletes a settlement with an undo toast. Deleted settlements are hidden right away
 * (`hiddenIds`) and shown again if the delete fails or is undone.
 */
export function useSettlementDelete(groupId: string) {
  const t = useTranslations("settlements");
  const tc = useTranslations("common");
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());

  async function remove(settlement: SettlementHistoryClient) {
    setHiddenIds((prev) => new Set(prev).add(settlement.id));

    const result = await deleteSettlement(settlement.id);
    if (result.error) {
      toast.error(result.error);
      setHiddenIds((prev) => without(prev, settlement.id));
      return;
    }

    // The toast stays clickable while the restore runs; a second tap must not record it twice.
    let isRestoring = false;
    toast(t("settlementDeleted"), {
      action: {
        label: tc("undo"),
        onClick: async () => {
          if (isRestoring) return;
          isRestoring = true;
          const restored = await createSettlement({
            groupId,
            fromUserId: settlement.fromUserId,
            toUserId: settlement.toUserId,
            amount: settlement.amount,
            currency: settlement.currency,
            date: settlement.date.toISOString().slice(0, 10),
            note: settlement.note ?? undefined,
          });
          if (restored.error) {
            isRestoring = false;
            toast.error(restored.error);
            return;
          }
          setHiddenIds((prev) => without(prev, settlement.id));
          toast.success(tc("restored"));
        },
      },
      duration: 5000,
    });
  }

  return { hiddenIds, remove };
}
