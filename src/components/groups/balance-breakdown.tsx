"use client";
import Decimal from "decimal.js";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useGroupContext } from "@/contexts/group-context";
import { memberHistory } from "@/lib/balances/member-history";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { ExchangeRates } from "@/types/currency";
import type { ExpenseBreakdownClient, SettlementBreakdownClient } from "@/types/database";

export interface MemberSpend {
  userId: string;
  paid: string;
  share: string;
}

interface SerializableNetBalance {
  userId: string;
  netAmount: string;
}

interface BalanceBreakdownProps {
  balances: SerializableNetBalance[];
  expenses: ExpenseBreakdownClient[];
  settlements: SettlementBreakdownClient[];
  memberSpend: MemberSpend[];
  grandTotal: string;
  ratesByDate: Record<string, ExchangeRates>;
}

export function BalanceBreakdown({
  balances,
  expenses,
  settlements,
  memberSpend,
  grandTotal,
  ratesByDate,
}: BalanceBreakdownProps) {
  const {
    members,
    groupCurrency: currency,
    currentMemberId: highlightedUserId,
  } = useGroupContext();
  const t = useTranslations("balances");
  const tc = useTranslations("common");
  const [expandedMembers, setExpandedMembers] = useState<Set<string>>(new Set());

  const toggleMember = (userId: string) => {
    setExpandedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  const balanceMap = new Map(balances.map((b) => [b.userId, b]));
  const spendMap = new Map(memberSpend.map((s) => [s.userId, s]));

  const rateMap = new Map(Object.entries(ratesByDate));
  const zero = new Decimal(0);
  const cents = new Decimal("0.005");

  const sortedMembers = [...members].sort((a, b) => {
    if (highlightedUserId) {
      if (a.id === highlightedUserId) return -1;
      if (b.id === highlightedUserId) return 1;
    }
    return new Decimal(spendMap.get(b.id)?.paid ?? 0).comparedTo(spendMap.get(a.id)?.paid ?? 0);
  });

  return (
    <div className="space-y-3">
      {/* Grand total line */}
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-sm font-semibold text-muted-foreground">{t("groupTotal")}</span>
        <span className="font-bold tabular-nums">{formatCurrency(grandTotal, currency)}</span>
      </div>

      {/* Member cards */}
      <ul className="space-y-2">
        {sortedMembers.map((member) => {
          const balance = balanceMap.get(member.id);
          const spend = spendMap.get(member.id);
          const isExpanded = expandedMembers.has(member.id);
          const isHighlightedUser = member.id === highlightedUserId;

          // The page only renders this when every rate is available.
          const transactions = memberHistory(member.id, expenses, settlements, currency, rateMap);
          const transactionCount = transactions.length;
          const netAmount = balance?.netAmount ?? "0";
          const netValue = new Decimal(netAmount);

          return (
            <li
              key={member.id}
              className={cn(
                "rounded-lg border bg-card overflow-hidden",
                isHighlightedUser && "border-primary/30 bg-primary/5"
              )}
            >
              {/* Card header: name + paid/share + balance */}
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "font-medium text-sm truncate",
                      isHighlightedUser && "text-primary"
                    )}
                  >
                    {isHighlightedUser ? tc("you") : member.name}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("paidAndShare", {
                      paid: formatCurrency(spend?.paid ?? "0", currency),
                      share: formatCurrency(spend?.share ?? "0", currency),
                    })}
                  </p>
                </div>
                <span
                  className={cn(
                    "text-base font-semibold tabular-nums shrink-0",
                    netValue.gt(zero) && "text-green-800 dark:text-green-400",
                    netValue.lt(zero) && "text-red-600 dark:text-red-400"
                  )}
                >
                  {netValue.gt(zero) && "+"}
                  {formatCurrency(netAmount, currency)}
                </span>
              </div>

              {/* Expandable toggle + transaction list */}
              {transactionCount > 0 && (
                <>
                  <button
                    onClick={() => toggleMember(member.id)}
                    className="w-full flex items-center gap-2 px-4 py-2 border-t bg-muted/20 hover:bg-muted/40 transition-colors text-xs text-muted-foreground"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    {tc("transaction", { count: transactionCount })}
                  </button>

                  {isExpanded && (
                    <div className="divide-y border-t">
                      {transactions.map((tx) => {
                        const impact = tx.impact;
                        const bal = tx.runningBalance;

                        if (tx.kind === "expense") {
                          const expense = tx.expense;
                          const isPayer = expense.payerId === member.id;
                          const payerName = isPayer
                            ? isHighlightedUser
                              ? tc("you")
                              : member.name
                            : expense.payer.name;

                          return (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-3 px-4 py-3 pl-9 bg-muted/10"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium truncate">{expense.title}</p>
                                <p className="text-xs text-muted-foreground">
                                  {formatDate(expense.date)}
                                  <span>
                                    {" · "}
                                    {t("paidBy", { name: payerName })}
                                  </span>
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span
                                  className={cn(
                                    "text-sm font-semibold tabular-nums",
                                    bal.gt(cents) && "text-green-800 dark:text-green-400",
                                    bal.lt(cents.negated()) && "text-red-600 dark:text-red-400"
                                  )}
                                >
                                  {bal.gt(cents) && "+"}
                                  {formatCurrency(bal.toFixed(2), currency)}
                                </span>
                                <p className={cn("text-[10px] tabular-nums text-muted-foreground")}>
                                  {impact.gt(cents) && "+"}
                                  {formatCurrency(impact.toFixed(2), currency)}
                                </p>
                              </div>
                            </div>
                          );
                        }

                        if (tx.kind === "settlement") {
                          const settlement = tx.settlement;
                          const isPayer = settlement.fromUserId === member.id;
                          const otherUser = isPayer ? settlement.toUser : settlement.fromUser;

                          return (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-3 px-4 py-3 pl-9 bg-muted/10"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium truncate">
                                  {isPayer
                                    ? t("settlementTo", {
                                        name: otherUser.name,
                                      })
                                    : t("settlementFrom", {
                                        name: otherUser.name,
                                      })}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {formatDate(settlement.date)}
                                  <span>
                                    {" · "}
                                    {formatCurrency(
                                      settlement.amount.toString(),
                                      settlement.currency
                                    )}
                                  </span>
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span
                                  className={cn(
                                    "text-sm font-semibold tabular-nums",
                                    bal.gt(cents) && "text-green-800 dark:text-green-400",
                                    bal.lt(cents.negated()) && "text-red-600 dark:text-red-400"
                                  )}
                                >
                                  {bal.gt(cents) && "+"}
                                  {formatCurrency(bal.toFixed(2), currency)}
                                </span>
                                <p className={cn("text-[10px] tabular-nums text-muted-foreground")}>
                                  {impact.gt(cents) && "+"}
                                  {formatCurrency(impact.toFixed(2), currency)}
                                </p>
                              </div>
                            </div>
                          );
                        }
                      })}
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
