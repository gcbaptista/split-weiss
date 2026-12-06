"use client";
import Decimal from "decimal.js";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import type { MemberHistoryItem } from "@/lib/balances/member-history";
import { formatDay } from "@/lib/dates";
import { cn, formatCurrency } from "@/lib/utils";
import type { ExpenseBreakdownClient, SettlementBreakdownClient } from "@/types/database";

type HistoryItem = MemberHistoryItem<ExpenseBreakdownClient, SettlementBreakdownClient>;

// Running balances within half a cent of zero count as settled.
const CENTS = new Decimal("0.005");

function signColor(value: Decimal, threshold: Decimal) {
  if (value.gt(threshold)) return "text-green-800 dark:text-green-400";
  if (value.lt(threshold.negated())) return "text-red-600 dark:text-red-400";
  return undefined;
}

function SignedAmount({
  value,
  currency,
  threshold = CENTS,
}: {
  value: Decimal;
  currency: string;
  threshold?: Decimal;
}) {
  const locale = useLocale();
  return (
    <>
      {value.gt(threshold) && "+"}
      {formatCurrency(value.toString(), currency, locale)}
    </>
  );
}

interface MemberBalanceCardProps {
  memberId: string;
  name: string;
  isMe: boolean;
  netAmount: string;
  paid: string;
  share: string;
  currency: string;
  history: HistoryItem[];
}

export function MemberBalanceCard({
  memberId,
  name,
  isMe,
  netAmount,
  paid,
  share,
  currency,
  history,
}: MemberBalanceCardProps) {
  const locale = useLocale();
  const t = useTranslations("balances");
  const tc = useTranslations("common");
  const [isExpanded, setIsExpanded] = useState(false);
  const net = new Decimal(netAmount);
  const zero = new Decimal(0);
  const Chevron = isExpanded ? ChevronDown : ChevronRight;

  return (
    <li
      className={cn(
        "rounded-lg border bg-card overflow-hidden",
        isMe && "border-primary/30 bg-primary/5"
      )}
    >
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className={cn("font-medium text-sm truncate", isMe && "text-primary")}>
            {isMe ? tc("you") : name}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("paidAndShare", {
              paid: formatCurrency(paid, currency, locale),
              share: formatCurrency(share, currency, locale),
            })}
          </p>
        </div>
        <span className={cn("text-base font-semibold tabular-nums shrink-0", signColor(net, zero))}>
          <SignedAmount value={net} currency={currency} threshold={zero} />
        </span>
      </div>

      {history.length > 0 && (
        <>
          <button
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="w-full flex items-center gap-2 px-4 py-2 border-t bg-muted/20 hover:bg-muted/40 transition-colors text-xs text-muted-foreground"
          >
            <Chevron className="h-3 w-3" />
            {tc("transaction", { count: history.length })}
          </button>
          {isExpanded && (
            <div className="divide-y border-t">
              {history.map((item) => (
                <HistoryRow
                  key={item.id}
                  item={item}
                  memberId={memberId}
                  memberName={isMe ? tc("you") : name}
                  currency={currency}
                />
              ))}
            </div>
          )}
        </>
      )}
    </li>
  );
}

function HistoryRow({
  item,
  memberId,
  memberName,
  currency,
}: {
  item: HistoryItem;
  memberId: string;
  memberName: string;
  currency: string;
}) {
  const locale = useLocale();
  const t = useTranslations("balances");

  let title: string;
  let detail: string;
  if (item.kind === "expense") {
    const { expense } = item;
    const payerName = expense.payerId === memberId ? memberName : expense.payer.name;
    title = expense.title;
    detail = t("paidBy", { name: payerName });
  } else {
    const { settlement } = item;
    title =
      settlement.fromUserId === memberId
        ? t("settlementTo", { name: settlement.toUser.name })
        : t("settlementFrom", { name: settlement.fromUser.name });
    detail = formatCurrency(settlement.amount, settlement.currency, locale);
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 pl-9 bg-muted/10">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{title}</p>
        <p className="text-xs text-muted-foreground">
          {formatDay(item.date, locale)}
          <span> · {detail}</span>
        </p>
      </div>
      <div className="text-right shrink-0">
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            signColor(item.runningBalance, CENTS)
          )}
        >
          <SignedAmount value={item.runningBalance} currency={currency} />
        </span>
        <p className="text-[10px] tabular-nums text-muted-foreground">
          <SignedAmount value={item.impact} currency={currency} />
        </p>
      </div>
    </div>
  );
}
