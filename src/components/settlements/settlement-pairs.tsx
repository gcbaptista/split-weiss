"use client";
import Decimal from "decimal.js";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { createSettlement, deleteSettlement } from "@/app/actions/settlement.actions";
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog";
import { SettlementPairCard } from "@/components/settlements/settlement-pair-card";
import { EmptyState } from "@/components/shared/empty-state";
import { useGroupContext } from "@/contexts/group-context";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { dayKey } from "@/lib/dates";
import { buildPairs, type DebtItem, pairKey } from "@/lib/settlements/pairs";
import type { SettlementHistoryClient } from "@/types/database";

interface SettlementPairsProps {
  debts: DebtItem[];
  settlements: SettlementHistoryClient[];
}

export function SettlementPairs({ debts, settlements }: SettlementPairsProps) {
  const { groupId, groupCurrency: currency, members, currentMemberId } = useGroupContext();
  const t = useTranslations("settlements");
  const tc = useTranslations("common");
  const [selectedDebt, setSelectedDebt] = useState<DebtItem | null>(null);
  const { hiddenIds, deleteItem } = useUndoableDelete({
    remove: (s: SettlementHistoryClient) => deleteSettlement(s.id),
    restore: (s) =>
      createSettlement({
        groupId,
        fromUserId: s.fromUserId,
        toUserId: s.toUserId,
        amount: s.amount,
        currency: s.currency,
        date: dayKey(s.date),
        note: s.note ?? undefined,
      }),
    deletedMessage: t("settlementDeleted"),
  });
  // Pairs just settled here, shown as settled until the new `debts` arrive, so the
  // "Settle up" button can't be tapped twice for the same debt.
  const [settlingKeys, setSettlingKeys] = useState<ReadonlySet<string>>(new Set());
  const [prevDebts, setPrevDebts] = useState(debts);
  if (prevDebts !== debts) {
    setPrevDebts(debts);
    setSettlingKeys(new Set());
  }

  const pairs = buildPairs(debts, settlements, members, {
    settlingKeys,
    hiddenSettlementIds: hiddenIds,
    currentMemberId,
  });

  if (pairs.length === 0) {
    return (
      <EmptyState
        icon="🤝"
        title={t("noSettlements")}
        description={t("noSettlementsDescription")}
      />
    );
  }

  const label = (userId: string, name: string) => (userId === currentMemberId ? tc("you") : name);

  return (
    <>
      <ul className="space-y-2">
        {pairs.map((pair) => (
          <SettlementPairCard
            key={pair.key}
            pair={pair}
            currency={currency}
            currentMemberId={currentMemberId}
            onSettleUp={() => setSelectedDebt(pair.debt)}
            onDelete={deleteItem}
          />
        ))}
      </ul>
      <SettleUpDialog
        open={!!selectedDebt}
        onOpenChange={(v) => !v && setSelectedDebt(null)}
        debt={
          selectedDebt && {
            fromUserId: selectedDebt.fromUserId,
            toUserId: selectedDebt.toUserId,
            amount: new Decimal(selectedDebt.amount),
            fromName: label(selectedDebt.fromUserId, selectedDebt.fromName),
            toName: label(selectedDebt.toUserId, selectedDebt.toName),
          }
        }
        groupId={groupId}
        currency={currency}
        onSettled={() => {
          if (selectedDebt) setSettlingKeys((prev) => new Set(prev).add(pairKey(selectedDebt)));
        }}
      />
    </>
  );
}
