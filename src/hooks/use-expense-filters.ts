/** @file State for the expense list's search, filters, sort and grouping. */
import { useMemo, useState } from "react";

import {
  activeFilterCount,
  type ExpenseFilters,
  filterExpenses,
  type GroupBy,
  groupExpenses,
  NO_FILTERS,
  type SortBy,
  sortExpenses,
} from "@/lib/expenses/filters";
import type { ExpenseWithSplitsClient } from "@/types/database";

interface UseExpenseFiltersOptions {
  expenses: ExpenseWithSplitsClient[];
  currentMemberId: string | null | undefined;
  groupCurrency: string;
  /** Group-currency amounts of foreign expenses, by expense id; absent when no rate exists. */
  convertedAmounts: Record<string, string>;
}

export function useExpenseFilters({
  expenses,
  currentMemberId,
  groupCurrency,
  convertedAmounts,
}: UseExpenseFiltersOptions) {
  const [filters, setFilters] = useState<ExpenseFilters>(NO_FILTERS);
  const [sortBy, setSortBy] = useState<SortBy>("newest");
  const [groupBy, setGroupBy] = useState<GroupBy>("none");

  const currencies = useMemo(
    () => [...new Set(expenses.map((e) => e.currency))].sort(),
    [expenses]
  );

  const visibleExpenses = useMemo(
    () =>
      sortExpenses(
        filterExpenses(expenses, filters, currentMemberId),
        sortBy,
        groupCurrency,
        convertedAmounts
      ),
    [expenses, filters, currentMemberId, sortBy, groupCurrency, convertedAmounts]
  );

  const groupedExpenses = useMemo(
    () => (groupBy === "none" ? null : groupExpenses(visibleExpenses, groupBy)),
    [visibleExpenses, groupBy]
  );

  return {
    filters,
    updateFilters: (patch: Partial<ExpenseFilters>) => setFilters((f) => ({ ...f, ...patch })),
    // Keeps the search: clearing applies to the panel's filters.
    clearFilters: () => setFilters((f) => ({ ...NO_FILTERS, query: f.query })),
    activeFilterCount: activeFilterCount(filters),
    sortBy,
    setSortBy,
    groupBy,
    setGroupBy,
    currencies,
    visibleExpenses,
    groupedExpenses,
  };
}
