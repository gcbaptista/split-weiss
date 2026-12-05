import Decimal from "decimal.js";
import { notFound } from "next/navigation";

import { ExpenseList } from "@/components/expenses/expense-list";
import { convertToGroup } from "@/lib/currency/converter";
import { fetchRatesMap } from "@/lib/currency/frankfurter";
import { getGroupExpenses } from "@/lib/data/expenses";
import { getAuthorizedGroup } from "@/lib/group-access";

interface PageProps {
  params: Promise<{ groupId: string }>;
}

export default async function GroupExpensesPage({ params }: PageProps) {
  const { groupId } = await params;
  const [group, expenses] = await Promise.all([
    getAuthorizedGroup(groupId),
    getGroupExpenses(groupId),
  ]);

  if (!group) notFound();

  // "≈" amounts use each expense's own date, like the balances. No rate → original amount only.
  const foreignExpenses = expenses.filter((e) => e.currency !== group.currency);
  let convertedAmounts: Record<string, string> = {};

  if (foreignExpenses.length > 0) {
    try {
      const dates = [...new Set(foreignExpenses.map((e) => e.date.toISOString().slice(0, 10)))];
      const { ratesByDate } = await fetchRatesMap(group.currency, [...dates, "latest"]);
      convertedAmounts = Object.fromEntries(
        foreignExpenses.flatMap((e) => {
          const converted = convertToGroup(
            e.amount,
            e.currency,
            e.date,
            group.currency,
            ratesByDate
          );
          return converted
            ? [[e.id, converted.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString()]]
            : [];
        })
      );
    } catch (e) {
      console.warn("[expenses page] rates unavailable", e);
    }
  }

  return <ExpenseList expenses={expenses} convertedAmounts={convertedAmounts} />;
}
