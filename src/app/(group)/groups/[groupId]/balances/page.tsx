import Decimal from "decimal.js";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { BalanceBreakdown } from "@/components/groups/balance-breakdown";
import { EmptyState } from "@/components/shared/empty-state";
import { RatesUnavailable, StaleRatesWarning } from "@/components/shared/rate-notices";
import { calculateBalances } from "@/lib/balances/calculator";
import { convertToGroup } from "@/lib/currency/converter";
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

  const dates = [
    ...new Set([...expenses, ...settlements].map((item) => item.date.toISOString().slice(0, 10))),
  ];
  const { ratesByDate, staleDates } = await fetchRatesMap(groupCurrency, [...dates, "latest"]);

  const result = calculateBalances(expenses, settlements, groupCurrency, ratesByDate);
  if (!result.ok) return <RatesUnavailable missing={result.missing} />;

  // Every rate is available past the check above.
  const toGroup = (amount: { toString(): string }, currency: string, date: Date) =>
    convertToGroup(amount.toString(), currency, date, groupCurrency, ratesByDate) ?? new Decimal(0);

  let grandTotal = new Decimal(0);
  const paidMap = new Map<string, Decimal>();
  const shareMap = new Map<string, Decimal>();

  for (const expense of expenses) {
    const convertedAmount = toGroup(expense.amount, expense.currency, expense.date);
    grandTotal = grandTotal.plus(convertedAmount);
    paidMap.set(
      expense.payerId,
      (paidMap.get(expense.payerId) ?? new Decimal(0)).plus(convertedAmount)
    );

    for (const split of expense.splits) {
      shareMap.set(
        split.userId,
        (shareMap.get(split.userId) ?? new Decimal(0)).plus(
          toGroup(split.amount, expense.currency, expense.date)
        )
      );
    }
  }

  const memberSpend = members.map((member) => ({
    userId: member.id,
    paid: (paidMap.get(member.id) ?? new Decimal(0)).toString(),
    share: (shareMap.get(member.id) ?? new Decimal(0)).toString(),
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
  const ratesForClient = Object.fromEntries(
    [...ratesByDate].map(([date, r]) => [
      date,
      {
        ...r,
        rates: Object.fromEntries(
          Object.entries(r.rates).filter(([currency]) => usedCurrencies.has(currency))
        ),
      },
    ])
  );

  return (
    <div className="space-y-6">
      {hasStaleRates && <StaleRatesWarning message={t("staleRatesWarning")} />}

      <BalanceBreakdown
        balances={allBalances}
        expenses={expenses}
        settlements={settlements}
        memberSpend={memberSpend}
        grandTotal={grandTotal.toString()}
        ratesByDate={ratesForClient}
      />
    </div>
  );
}
