import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { SettlementPairs } from "@/components/settlements/settlement-pairs";
import { EmptyState } from "@/components/shared/empty-state";
import { RatesUnavailable, StaleRatesWarning } from "@/components/shared/rate-notices";
import { calculateBalances } from "@/lib/balances/calculator";
import { simplifyDebts } from "@/lib/balances/simplifier";
import { fetchRatesMap } from "@/lib/currency/frankfurter";
import { getGroupExpensesForCalculation } from "@/lib/data/expenses";
import { getGroupSettlementHistory } from "@/lib/data/settlements";
import { getAuthorizedGroup } from "@/lib/group-access";

interface PageProps {
  params: Promise<{ groupId: string }>;
}

export default async function SettlementsPage({ params }: PageProps) {
  const { groupId } = await params;
  const [group, expenses, settlements, t] = await Promise.all([
    getAuthorizedGroup(groupId),
    getGroupExpensesForCalculation(groupId),
    getGroupSettlementHistory(groupId),
    getTranslations("settlements"),
  ]);

  if (!group) notFound();

  if (group.members.length < 2) {
    return (
      <EmptyState icon="🤝" title={t("needAtLeast2")} description={t("needAtLeast2Description")} />
    );
  }

  const dates = [
    ...new Set([...expenses, ...settlements].map((item) => item.date.toISOString().slice(0, 10))),
  ];
  const { ratesByDate, staleDates } = await fetchRatesMap(group.currency, [...dates, "latest"]);

  const result = calculateBalances(expenses, settlements, group.currency, ratesByDate);
  if (!result.ok) return <RatesUnavailable missing={result.missing} />;

  const debts = simplifyDebts(result.balances);
  const userMap = new Map(group.members.map((member) => [member.id, member]));
  const hasStaleRates = staleDates.length > 0 || result.isApproximate;

  const debtsWithNames = debts.map((debt) => ({
    fromUserId: debt.fromUserId,
    fromName: userMap.get(debt.fromUserId)?.name ?? "?",
    toUserId: debt.toUserId,
    toName: userMap.get(debt.toUserId)?.name ?? "?",
    amount: debt.amount.toString(),
  }));

  const serializedSettlements = settlements.map((s) => ({
    ...s,
    amount: s.amount.toString(),
  }));

  return (
    <div className="space-y-6">
      {hasStaleRates && <StaleRatesWarning message={t("staleRatesWarning")} />}
      <SettlementPairs debts={debtsWithNames} settlements={serializedSettlements} />
    </div>
  );
}
