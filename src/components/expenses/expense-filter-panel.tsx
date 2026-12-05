"use client";

import { ArrowDownNarrowWide, ArrowUpNarrowWide, ListFilter, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type ExpenseFilters,
  GROUP_OPTIONS,
  type GroupBy,
  SORT_OPTIONS,
  type SortBy,
} from "@/lib/expenses/filters";
import type { MemberSummary } from "@/types/database";

import { FilterFields } from "./expense-filter-fields";

const SORT_LABELS = {
  newest: "sortNewest",
  oldest: "sortOldest",
  highest: "sortHighest",
  lowest: "sortLowest",
} as const satisfies Record<SortBy, string>;

const GROUP_LABELS = {
  none: "groupByNone",
  day: "groupByDay",
  month: "groupByMonth",
  week: "groupByWeek",
  payer: "groupByPayer",
} as const satisfies Record<GroupBy, string>;

const isOneOf = <T extends string>(options: readonly T[], value: string | null): value is T =>
  value !== null && (options as readonly string[]).includes(value);

export interface ExpenseFilterPanelProps {
  members: MemberSummary[];
  currentMemberId: string | null | undefined;
  currencies: string[];
  filters: ExpenseFilters;
  onFiltersChange: (patch: Partial<ExpenseFilters>) => void;
  onClearFilters: () => void;
  activeFilterCount: number;
  sortBy: SortBy;
  onSortByChange: (sortBy: SortBy) => void;
  groupBy: GroupBy;
  onGroupByChange: (groupBy: GroupBy) => void;
}

export function ExpenseFilterPanel({
  members,
  currentMemberId,
  currencies,
  filters,
  onFiltersChange,
  onClearFilters,
  activeFilterCount,
  sortBy,
  onSortByChange,
  groupBy,
  onGroupByChange,
}: ExpenseFilterPanelProps) {
  const t = useTranslations("expenses");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row">
        <Input
          value={filters.query}
          onChange={(event) => onFiltersChange({ query: event.target.value })}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="h-10 sm:flex-1"
        />
        <SortAndGroupSelects
          sortBy={sortBy}
          onSortByChange={onSortByChange}
          groupBy={groupBy}
          onGroupByChange={onGroupByChange}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button
          variant={isOpen ? "default" : "outline"}
          size="sm"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="h-8 gap-1.5"
        >
          <ListFilter className="h-3.5 w-3.5" />
          {t("moreFilters")}
          {activeFilterCount > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-4 min-w-4 px-1 text-[10px]">
              {activeFilterCount}
            </Badge>
          )}
        </Button>
        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="h-8 gap-1 text-xs text-muted-foreground"
          >
            <X className="h-3 w-3" />
            {t("clearFilters")}
          </Button>
        )}
        {currentMemberId && <ColorLegend />}
      </div>

      {isOpen && (
        <FilterFields
          members={members}
          currentMemberId={currentMemberId}
          currencies={currencies}
          filters={filters}
          onFiltersChange={onFiltersChange}
        />
      )}
    </>
  );
}

function ColorLegend() {
  const t = useTranslations("expenses");
  return (
    <div className="ml-auto flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500/40 border border-emerald-500/60" />
        {t("youPaid")}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary/40 border border-primary/60" />
        {t("youOwe")}
      </span>
    </div>
  );
}

function SortAndGroupSelects({
  sortBy,
  onSortByChange,
  groupBy,
  onGroupByChange,
}: Pick<ExpenseFilterPanelProps, "sortBy" | "onSortByChange" | "groupBy" | "onGroupByChange">) {
  const t = useTranslations("expenses");
  const SortIcon =
    sortBy === "newest" || sortBy === "oldest" ? ArrowDownNarrowWide : ArrowUpNarrowWide;
  return (
    <div className="flex gap-2">
      <Select value={sortBy} onValueChange={(v) => isOneOf(SORT_OPTIONS, v) && onSortByChange(v)}>
        <SelectTrigger className="h-10 w-full sm:w-44" aria-label={t("sortLabel")}>
          <SelectValue>
            <SortIcon className="mr-1.5 inline h-3.5 w-3.5" />
            {t(SORT_LABELS[sortBy])}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {SORT_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {t(SORT_LABELS[option])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={groupBy}
        onValueChange={(v) => isOneOf(GROUP_OPTIONS, v) && onGroupByChange(v)}
      >
        <SelectTrigger className="h-10 w-full sm:w-40" aria-label={t("groupLabel")}>
          <SelectValue>{t(GROUP_LABELS[groupBy])}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {GROUP_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {t(GROUP_LABELS[option])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
