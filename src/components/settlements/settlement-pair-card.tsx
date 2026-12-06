"use client";
import { ArrowRight, Check, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/dates";
import type { SettlementPair } from "@/lib/settlements/pairs";
import { cn, formatCurrency } from "@/lib/utils";
import type { SettlementHistoryClient } from "@/types/database";

interface SettlementPairCardProps {
  pair: SettlementPair<SettlementHistoryClient>;
  currency: string;
  currentMemberId: string | null | undefined;
  onSettleUp: () => void;
  onDelete: (settlement: SettlementHistoryClient) => void;
}

export function SettlementPairCard({
  pair,
  currency,
  currentMemberId,
  onSettleUp,
  onDelete,
}: SettlementPairCardProps) {
  const locale = useLocale();
  const t = useTranslations("settlements");
  const tc = useTranslations("common");
  const { debt } = pair;
  const isFromMe = pair.fromUserId === currentMemberId;
  const isToMe = pair.toUserId === currentMemberId;
  const involvesMe = !!currentMemberId && (isFromMe || isToMe);

  return (
    <li
      className={cn(
        "rounded-lg border bg-card overflow-hidden",
        involvesMe && debt && "border-primary/30 bg-primary/5"
      )}
    >
      <div className="p-4 space-y-2 sm:flex sm:items-center sm:justify-between sm:space-y-0">
        <div className="flex items-center gap-2 text-sm min-w-0">
          {!debt && <Check className="h-4 w-4 text-green-800 dark:text-green-400 shrink-0" />}
          <PartyName name={isFromMe ? tc("you") : pair.fromName} isMe={isFromMe} />
          <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
          <PartyName name={isToMe ? tc("you") : pair.toName} isMe={isToMe} />
        </div>
        <div className="flex items-center justify-between sm:justify-end sm:gap-3">
          {debt ? (
            <>
              <span className="text-base font-semibold tabular-nums">
                {formatCurrency(debt.amount, currency, locale)}
              </span>
              <Button size="sm" variant={involvesMe ? "default" : "outline"} onClick={onSettleUp}>
                {t("settleUp")}
              </Button>
            </>
          ) : (
            <span className="text-xs text-green-800 dark:text-green-400 font-medium">
              {t("settledUp")}
            </span>
          )}
        </div>
      </div>

      {pair.settlements.length > 0 && (
        <PairHistory settlements={pair.settlements} onDelete={onDelete} />
      )}
    </li>
  );
}

function PartyName({ name, isMe }: { name: string; isMe: boolean }) {
  return (
    <span
      className={cn(
        "text-sm font-medium truncate max-w-[120px] sm:max-w-none",
        isMe && "text-primary"
      )}
    >
      {name}
    </span>
  );
}

function PairHistory({
  settlements,
  onDelete,
}: {
  settlements: SettlementHistoryClient[];
  onDelete: (settlement: SettlementHistoryClient) => void;
}) {
  const locale = useLocale();
  const tc = useTranslations("common");
  const [isExpanded, setIsExpanded] = useState(false);
  const Chevron = isExpanded ? ChevronDown : ChevronRight;

  return (
    <>
      <button
        onClick={() => setIsExpanded((v) => !v)}
        aria-expanded={isExpanded}
        className="w-full flex items-center gap-2 px-4 py-2 border-t bg-muted/20 hover:bg-muted/40 transition-colors text-xs text-muted-foreground"
      >
        <Chevron className="h-3 w-3" />
        {tc("pastSettlement", { count: settlements.length })}
      </button>
      {isExpanded && (
        <div className="divide-y border-t">
          {settlements.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 pl-9 bg-muted/10"
            >
              <p className="min-w-0 text-xs text-muted-foreground">
                {formatDay(s.date, locale)}
                {s.note && <span> · {s.note}</span>}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-medium tabular-nums text-green-800 dark:text-green-400">
                  {formatCurrency(s.amount, s.currency, locale)}
                </span>
                <button
                  onClick={() => onDelete(s)}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                  aria-label={tc("delete")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
