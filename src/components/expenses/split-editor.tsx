"use client";

import Decimal from "decimal.js";
import { AlertCircle, Lock, LockOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { SplitInputActions, SplitInputState } from "@/hooks/use-split-inputs";
import { CURRENCY_SYMBOLS } from "@/lib/currency/constants";
import type { SplitResult } from "@/lib/splitting";
import { cn } from "@/lib/utils";
import type { MemberSummary, SplitMode } from "@/types/database";

import { SplitModeSelector } from "./split-mode-selector";

const BAR_COLORS = [
  "bg-blue-400",
  "bg-emerald-400",
  "bg-amber-400",
  "bg-rose-400",
  "bg-violet-400",
  "bg-cyan-400",
  "bg-orange-400",
  "bg-pink-400",
];

function SplitPreviewBar({ splits }: { splits: SplitResult[] }) {
  const total = splits.reduce((s, m) => s.plus(m.amount), new Decimal(0));
  if (total.lte(0)) return null;
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
      {splits.map((s, i) => {
        const pct = s.amount.div(total).mul(100).toFixed(1);
        return (
          <div
            key={s.userId}
            style={{ width: `${pct}%` }}
            className={BAR_COLORS[i % BAR_COLORS.length]}
          />
        );
      })}
    </div>
  );
}

interface SplitEditorProps {
  members: MemberSummary[];
  splitMode: SplitMode;
  splitInputs: SplitInputState[];
  actions: SplitInputActions;
  splits: SplitResult[] | null;
  splitError: string | null;
  currency: string;
  hasAmount: boolean;
}

export function SplitEditor({
  members,
  splitMode,
  splitInputs,
  actions,
  splits,
  splitError,
  currency,
  hasAmount,
}: SplitEditorProps) {
  const t = useTranslations("expenses");
  const names = new Map(members.map((m) => [m.id, m.name]));

  return (
    <div className="space-y-3">
      <Label>{t("split")}</Label>
      <SplitModeSelector value={splitMode} onChange={actions.changeMode} />

      <div className="space-y-2">
        {splitInputs.map((input) => (
          <SplitRow
            key={input.userId}
            input={input}
            name={names.get(input.userId) ?? "?"}
            isPercentage={splitMode === "PERCENTAGE"}
            computedAmount={splits?.find((s) => s.userId === input.userId)?.amount}
            currency={currency}
            actions={actions}
          />
        ))}
      </div>

      {splits && hasAmount && <SplitPreviewBar splits={splits} />}
      {splitError && (
        <p className="flex items-center gap-1 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          {splitError}
        </p>
      )}
    </div>
  );
}

function SplitRow({
  input,
  name,
  isPercentage,
  computedAmount,
  currency,
  actions,
}: {
  input: SplitInputState;
  name: string;
  isPercentage: boolean;
  computedAmount: Decimal | undefined;
  currency: string;
  actions: SplitInputActions;
}) {
  const t = useTranslations("expenses");
  const { userId, isIncluded, isLocked } = input;
  const switchId = `${isPercentage ? "pct-include" : "include"}-${userId}`;
  const lockLabel = isPercentage
    ? t(isLocked ? "unlockPercentage" : "lockPercentage")
    : t(isLocked ? "unlockAmount" : "lockAmount");

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md border px-3 py-2 transition-opacity",
        !isIncluded && "opacity-40"
      )}
    >
      <label
        htmlFor={switchId}
        className="min-w-0 flex-1 truncate text-sm font-medium cursor-pointer"
      >
        {name}
      </label>
      <Switch
        id={switchId}
        checked={isIncluded}
        onCheckedChange={(v) => actions.setIncluded(userId, v)}
      />
      <div className="flex items-center gap-1">
        {isPercentage ? (
          <Input
            type="text"
            inputMode="decimal"
            placeholder="0"
            aria-label={t("memberPercentageLabel", { name })}
            disabled={!isIncluded}
            value={input.percentage}
            onChange={(e) => actions.setPercentage(userId, e.target.value)}
            className="w-20 text-right"
          />
        ) : (
          <Input
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            aria-label={t("memberAmountLabel", { name })}
            disabled={!isIncluded}
            value={isLocked ? input.amount : (computedAmount?.toFixed(2) ?? "")}
            onChange={(e) => actions.setAmount(userId, e.target.value)}
            className="w-20 text-right"
          />
        )}
        <span className="text-sm text-muted-foreground shrink-0">
          {isPercentage ? "%" : (CURRENCY_SYMBOLS[currency] ?? currency)}
        </span>
      </div>
      <button
        type="button"
        disabled={!isIncluded}
        onClick={() => actions.toggleLock(userId)}
        className="shrink-0 text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-30 transition-colors"
        aria-label={lockLabel}
      >
        {isLocked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
      </button>
    </div>
  );
}
