import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { BalanceBreakdown } from "@/components/groups/balance-breakdown";
import { EmptyState } from "@/components/shared/empty-state";
import { RatesUnavailable, StaleRatesWarning } from "@/components/shared/rate-notices";
import { calculateBalances } from "@/lib/balances/calculator";
import { groupSpending } from "@/lib/balances/spending";
import { onlyCurrencies, rateDatesFor } from "@/lib/currency/converter";
import { fetchRatesMap } from "@/lib/currency/frankfurter";
import { getGroupExpensesForBreakdown } from "@/lib/data/expenses";
import { getGroupSettlementsForBreakdown } from "@/lib/data/settlements";
import { getAuthorizedGroup } from "@/lib/group-access";

interface PageProps {
  params: Promise<{ groupId: string }>;
}

export default async function BalancesPage({ params }: PageProps) {
  const { groupId } = await params;
  const [group, expenses, settlements, t] = await Promise.all([
    getAuthorizedGroup(groupId),
    getGroupExpensesForBreakdown(groupId),
    getGroupSettlementsForBreakdown(groupId),
    getTranslations("balances"),
  ]);

  if (!group) notFound();

  const groupCurrency = group.currency;
  const members = group.members;

  if (expenses.length === 0) {
    return (
      <EmptyState icon="⚖️" title={t("noExpenses")} description={t("noExpensesDescription")} />
    );
  }

  const { ratesByDate, staleDates } = await fetchRatesMap(
    groupCurrency,
    rateDatesFor([...expenses, ...settlements], groupCurrency)
  );

  const result = calculateBalances(expenses, settlements, groupCurrency, ratesByDate);
  if (!result.ok) return <RatesUnavailable missing={result.missing} />;

  // Every rate is available past the check above.
  const spending = groupSpending(expenses, groupCurrency, ratesByDate);
  const memberSpend = members.map((member) => ({
    userId: member.id,
    paid: spending.byMember.get(member.id)?.paid.toString() ?? "0",
    share: spending.byMember.get(member.id)?.share.toString() ?? "0",
  }));

  const allBalances = [...result.balances.values()].map((balance) => ({
    userId: balance.userId,
    netAmount: balance.netAmount.toString(),
  }));
  const hasStaleRates = staleDates.length > 0 || result.isApproximate;

  const usedCurrencies = new Set([
    groupCurrency,
    ...expenses.map((e) => e.currency),
    ...settlements.map((s) => s.currency),
  ]);

  return (
    <div className="space-y-6">
      {hasStaleRates && <StaleRatesWarning message={t("staleRatesWarning")} />}

      <BalanceBreakdown
        balances={allBalances}
        expenses={expenses}
        settlements={settlements}
        memberSpend={memberSpend}
        grandTotal={spending.total.toString()}
        ratesByDate={onlyCurrencies(ratesByDate, usedCurrencies)}
      />
    </div>
  );
}
