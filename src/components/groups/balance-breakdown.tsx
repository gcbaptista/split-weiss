"use client";
import Decimal from "decimal.js";
import { useLocale, useTranslations } from "next-intl";

import { MemberBalanceCard } from "@/components/groups/member-balance-card";
import { useGroupContext } from "@/contexts/group-context";
import { memberHistory } from "@/lib/balances/member-history";
import { formatCurrency } from "@/lib/utils";
import type { ExchangeRates } from "@/types/currency";
import type { ExpenseBreakdownClient, SettlementBreakdownClient } from "@/types/database";

interface MemberSpend {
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
  const locale = useLocale();
  const { members, groupCurrency: currency, currentMemberId } = useGroupContext();
  const t = useTranslations("balances");

  const balanceMap = new Map(balances.map((b) => [b.userId, b.netAmount]));
  const spendMap = new Map(memberSpend.map((s) => [s.userId, s]));
  const rateMap = new Map(Object.entries(ratesByDate));

  // Me first, then by amount paid.
  const sortedMembers = [...members].sort((a, b) => {
    if (a.id === currentMemberId) return -1;
    if (b.id === currentMemberId) return 1;
    return new Decimal(spendMap.get(b.id)?.paid ?? 0).comparedTo(spendMap.get(a.id)?.paid ?? 0);
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-sm font-semibold text-muted-foreground">{t("groupTotal")}</span>
        <span className="font-bold tabular-nums">
          {formatCurrency(grandTotal, currency, locale)}
        </span>
      </div>

      <ul className="space-y-2">
        {sortedMembers.map((member) => (
          <MemberBalanceCard
            key={member.id}
            memberId={member.id}
            name={member.name}
            isMe={member.id === currentMemberId}
            netAmount={balanceMap.get(member.id) ?? "0"}
            paid={spendMap.get(member.id)?.paid ?? "0"}
            share={spendMap.get(member.id)?.share ?? "0"}
            currency={currency}
            // The page only renders this when every rate is available.
            history={memberHistory(member.id, expenses, settlements, currency, rateMap)}
          />
        ))}
      </ul>
    </div>
  );
}
