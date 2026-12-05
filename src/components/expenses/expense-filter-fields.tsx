"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { MemberSummary } from "@/types/database";

import type { ExpenseFilterPanelProps } from "./expense-filter-panel";

export function FilterFields({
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
      <DateRangeFields
        dateFrom={filters.dateFrom}
        dateTo={filters.dateTo}
        onFiltersChange={onFiltersChange}
      />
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

function DateRangeFields({
  dateFrom,
  dateTo,
  onFiltersChange,
}: {
  dateFrom: string;
  dateTo: string;
  onFiltersChange: ExpenseFilterPanelProps["onFiltersChange"];
}) {
  const t = useTranslations("expenses");
  const id = useId();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <label htmlFor={`${id}-from`} className="text-xs text-muted-foreground shrink-0">
        {t("fromDate")}
      </label>
      <Input
        id={`${id}-from`}
        type="date"
        value={dateFrom}
        onChange={(e) => onFiltersChange({ dateFrom: e.target.value })}
        className="h-9 w-full sm:w-40"
      />
      <label htmlFor={`${id}-to`} className="text-xs text-muted-foreground shrink-0">
        {t("toDate")}
      </label>
      <Input
        id={`${id}-to`}
        type="date"
        value={dateTo}
        onChange={(e) => onFiltersChange({ dateTo: e.target.value })}
        className="h-9 w-full sm:w-40"
      />
    </div>
  );
}
