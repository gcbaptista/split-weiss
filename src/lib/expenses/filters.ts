/**
 * @file Filtering, sorting and grouping of the expense list. Expense dates are calendar days
 * stored at UTC midnight, so every day, week and month here is computed in UTC.
 */
import Decimal from "decimal.js";

import { dayKey } from "@/lib/dates";

export const SORT_OPTIONS = ["newest", "oldest", "highest", "lowest"] as const;
export const GROUP_OPTIONS = ["none", "day", "month", "week", "payer"] as const;
export type SortBy = (typeof SORT_OPTIONS)[number];
export type GroupBy = (typeof GROUP_OPTIONS)[number];

/** "all" means no filter for the id and currency fields; empty dates mean no bound. */
export interface ExpenseFilters {
  query: string;
  payerId: string;
  participantId: string;
  currency: string;
  onlyMine: boolean;
  /** YYYY-MM-DD, inclusive */
  dateFrom: string;
  /** YYYY-MM-DD, inclusive */
  dateTo: string;
}

export const NO_FILTERS: ExpenseFilters = {
  query: "",
  payerId: "all",
  participantId: "all",
  currency: "all",
  onlyMine: false,
  dateFrom: "",
  dateTo: "",
};

interface FilterableExpense {
  id: string;
  title: string;
  amount: string;
  currency: string;
  date: Date | string;
  payerId: string;
  splits: { userId: string }[];
}

/** Filters set in the panel; the search box isn't counted. */
export function activeFilterCount(filters: ExpenseFilters): number {
  return [
    filters.onlyMine,
    filters.payerId !== "all",
    filters.participantId !== "all",
    filters.currency !== "all",
    filters.dateFrom !== "",
    filters.dateTo !== "",
  ].filter(Boolean).length;
}

export function filterExpenses<E extends FilterableExpense>(
  expenses: E[],
  filters: ExpenseFilters,
  currentMemberId: string | null | undefined
): E[] {
  const query = filters.query.trim().toLowerCase();
  const involves = (e: E, memberId: string) =>
    e.payerId === memberId || e.splits.some((s) => s.userId === memberId);

  return expenses.filter((e) => {
    const day = dayKey(e.date);
    return (
      (!query || e.title.toLowerCase().includes(query) || e.amount.includes(query)) &&
      (filters.payerId === "all" || e.payerId === filters.payerId) &&
      (filters.participantId === "all" ||
        e.splits.some((s) => s.userId === filters.participantId)) &&
      (filters.currency === "all" || e.currency === filters.currency) &&
      (!filters.onlyMine || !currentMemberId || involves(e, currentMemberId)) &&
      (!filters.dateFrom || day >= filters.dateFrom) &&
      (!filters.dateTo || day <= filters.dateTo)
    );
  });
}

/**
 * Orders expenses by their amount in the group currency, so ¥1000 sorts below €100. Foreign
 * expenses with no rate come last in either direction.
 */
export function compareByGroupAmount(
  a: Pick<FilterableExpense, "id" | "amount" | "currency">,
  b: Pick<FilterableExpense, "id" | "amount" | "currency">,
  groupCurrency: string,
  convertedAmounts: Record<string, string>,
  direction: "asc" | "desc"
): number {
  const inGroup = (e: typeof a) =>
    e.currency === groupCurrency ? e.amount : convertedAmounts[e.id];
  const x = inGroup(a);
  const y = inGroup(b);
  if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
  const order = new Decimal(x).comparedTo(y);
  return direction === "asc" ? order : -order;
}

export function sortExpenses<E extends FilterableExpense>(
  expenses: E[],
  sortBy: SortBy,
  groupCurrency: string,
  convertedAmounts: Record<string, string>
): E[] {
  const time = (e: E) => new Date(e.date).getTime();
  const compare: Record<SortBy, (a: E, b: E) => number> = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    highest: (a, b) => compareByGroupAmount(a, b, groupCurrency, convertedAmounts, "desc"),
    lowest: (a, b) => compareByGroupAmount(a, b, groupCurrency, convertedAmounts, "asc"),
  };
  return [...expenses].sort(compare[sortBy]);
}

/** The Monday (YYYY-MM-DD) of the week containing `day`. */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - sinceMonday);
  return dayKey(d);
}

function groupKey(expense: FilterableExpense, groupBy: Exclude<GroupBy, "none">): string {
  if (groupBy === "payer") return expense.payerId;
  const day = dayKey(expense.date);
  if (groupBy === "day") return day;
  if (groupBy === "month") return day.slice(0, 7);
  return weekStart(day);
}

/** Expenses by group key (day, YYYY-MM, week's Monday or payer id), keeping their order. */
export function groupExpenses<E extends FilterableExpense>(
  expenses: E[],
  groupBy: Exclude<GroupBy, "none">
): Map<string, E[]> {
  const groups = new Map<string, E[]>();
  for (const expense of expenses) {
    const key = groupKey(expense, groupBy);
    const group = groups.get(key);
    if (group) group.push(expense);
    else groups.set(key, [expense]);
  }
  return groups;
}
