"use client";

import { ArrowDownNarrowWide, ArrowUpNarrowWide, ListFilter, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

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
import { Switch } from "@/components/ui/switch";
import {
  type ExpenseFilters,
  GROUP_OPTIONS,
  type GroupBy,
  SORT_OPTIONS,
  type SortBy,
} from "@/lib/expenses/filters";
import type { MemberSummary } from "@/types/database";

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

interface ExpenseFilterPanelProps {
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
  const SortIcon =
    sortBy === "newest" || sortBy === "oldest" ? ArrowDownNarrowWide : ArrowUpNarrowWide;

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
        <div className="flex gap-2">
          <Select
            value={sortBy}
            onValueChange={(v) => isOneOf(SORT_OPTIONS, v) && onSortByChange(v)}
          >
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

function FilterFields({
  members,
  currentMemberId,
  currencies,
  filters,
  onFiltersChange,
}: Pick<
  ExpenseFilterPanelProps,
  "members" | "currentMemberId" | "currencies" | "filters" | "onFiltersChange"
>) {
  const t = useTranslations("expenses");
  const id = useId();
  const nameOf = (memberId: string) => members.find((m) => m.id === memberId)?.name;

  return (
    <div className="mb-4 rounded-lg border bg-muted/30 p-3 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {currentMemberId && (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Switch
              checked={filters.onlyMine}
              onCheckedChange={(onlyMine) => onFiltersChange({ onlyMine })}
              size="sm"
            />
            {t("onlyMine")}
          </label>
        )}
        <MemberSelect
          label={t("filterByPayer")}
          allLabel={t("allPayers")}
          value={filters.payerId}
          selectedName={nameOf(filters.payerId)}
          members={members}
          onChange={(payerId) => onFiltersChange({ payerId })}
        />
        <MemberSelect
          label={t("filterByParticipant")}
          allLabel={t("allParticipants")}
          value={filters.participantId}
          selectedName={nameOf(filters.participantId)}
          members={members}
          onChange={(participantId) => onFiltersChange({ participantId })}
        />
        {currencies.length > 1 && (
          <Select
            value={filters.currency}
            onValueChange={(v) => onFiltersChange({ currency: v ?? "all" })}
          >
            <SelectTrigger className="h-9 w-full sm:w-32" aria-label={t("filterByCurrency")}>
              <SelectValue>
                {filters.currency === "all" ? t("allCurrencies") : filters.currency}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allCurrencies")}</SelectItem>
              {currencies.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={`${id}-from`} className="text-xs text-muted-foreground shrink-0">
          {t("fromDate")}
        </label>
        <Input
          id={`${id}-from`}
          type="date"
          value={filters.dateFrom}
          onChange={(e) => onFiltersChange({ dateFrom: e.target.value })}
          className="h-9 w-full sm:w-40"
        />
        <label htmlFor={`${id}-to`} className="text-xs text-muted-foreground shrink-0">
          {t("toDate")}
        </label>
        <Input
          id={`${id}-to`}
          type="date"
          value={filters.dateTo}
          onChange={(e) => onFiltersChange({ dateTo: e.target.value })}
          className="h-9 w-full sm:w-40"
        />
      </div>
    </div>
  );
}

function MemberSelect({
  label,
  allLabel,
  value,
  selectedName,
  members,
  onChange,
}: {
  label: string;
  allLabel: string;
  value: string;
  selectedName: string | undefined;
  members: MemberSummary[];
  onChange: (memberId: string) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v ?? "all")}>
      <SelectTrigger className="h-9 w-full sm:w-44" aria-label={label}>
        <SelectValue>{selectedName ?? allLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            {m.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
