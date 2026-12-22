/**
 * @file Split rows of the expense form (included, locked, amount, percentage) and the splits they
 * produce.
 */
import Decimal from "decimal.js";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { UserFacingError } from "@/lib/errors";
import { calculateLock, calculatePercentage, type SplitResult } from "@/lib/splitting";
import { evenPercentages, redistributePercentages } from "@/lib/splitting/percentage-inputs";
import { sanitizeDecimalInput } from "@/lib/utils";
import type { ExpenseWithSplitsClient, MemberSummary, SplitMode } from "@/types/database";

/** The typed amount as a positive Decimal, or null while it is empty, partial or not a number. */
function parsePositiveAmount(value: string): Decimal | null {
  try {
    const amount = new Decimal(value);
    return amount.isFinite() && amount.gt(0) ? amount : null;
  } catch {
    return null;
  }
}

export interface SplitInputState {
  userId: string;
  amount: string;
  percentage: string;
  isLocked: boolean;
  isIncluded: boolean;
}

interface UseSplitInputsOptions {
  members: MemberSummary[];
  initialExpense?: ExpenseWithSplitsClient | undefined;
  /** The amount as typed. */
  amount: string;
}

/**
 * For percentage expenses stored without percentages: derive them from the
 * amounts so they can be edited. The last one absorbs the rounding.
 */
function derivePercentages(expense?: ExpenseWithSplitsClient): Map<string, string> {
  const result = new Map<string, string>();
  if (!expense || expense.splitMode !== "PERCENTAGE") return result;
  if (expense.splits.every((s) => s.percentage != null)) return result;
  const total = new Decimal(expense.amount);
  if (total.isZero() || expense.splits.length === 0) return result;

  let assigned = new Decimal(0);
  expense.splits.forEach((s, i) => {
    const pct =
      i === expense.splits.length - 1
        ? new Decimal(100).minus(assigned)
        : new Decimal(s.amount).div(total).mul(100).toDecimalPlaces(2);
    assigned = assigned.plus(pct);
    result.set(s.userId, pct.toString());
  });
  return result;
}

/**
 * The split rows of the expense form and the splits they give for `amount`. Typing an amount or
 * percentage locks that row; percentages of unlocked rows follow so the total stays 100.
 */
export function useSplitInputs({ members, initialExpense, amount }: UseSplitInputsOptions) {
  const t = useTranslations("expenses");
  const tErrors = useTranslations("errors");
  const [splitMode, setSplitMode] = useState<SplitMode>(initialExpense?.splitMode ?? "LOCK");
  const [splitInputs, setSplitInputs] = useState<SplitInputState[]>(() => {
    const derivedPercentages = derivePercentages(initialExpense);
    return members.map((m) => {
      const s = initialExpense?.splits.find((sp) => sp.userId === m.id);
      return {
        userId: m.id,
        amount: s?.amount ?? "",
        percentage: s?.percentage ?? derivedPercentages.get(m.id) ?? "",
        isLocked: s?.isLocked ?? false,
        isIncluded: initialExpense ? s !== undefined : true,
      };
    });
  });

  const updateRow = (userId: string, change: (row: SplitInputState) => SplitInputState) =>
    setSplitInputs((rows) => rows.map((r) => (r.userId === userId ? change(r) : r)));

  const actions = {
    changeMode(mode: SplitMode) {
      if (mode === "PERCENTAGE") setSplitInputs(evenPercentages);
      setSplitMode(mode);
    },
    setIncluded(userId: string, isIncluded: boolean) {
      updateRow(userId, (r) => ({ ...r, isIncluded, isLocked: isIncluded && r.isLocked }));
    },
    toggleLock(userId: string) {
      updateRow(userId, (r) => ({ ...r, isLocked: !r.isLocked }));
    },
    setAmount(userId: string, value: string) {
      updateRow(userId, (r) => ({ ...r, amount: sanitizeDecimalInput(value), isLocked: true }));
    },
    setPercentage(userId: string, value: string) {
      setSplitInputs((rows) =>
        redistributePercentages(
          rows.map((r) =>
            r.userId === userId
              ? { ...r, percentage: sanitizeDecimalInput(value), isLocked: true }
              : r
          )
        )
      );
    },
  };

  const { splits, splitError } = useMemo((): {
    splits: SplitResult[] | null;
    splitError: string | null;
  } => {
    const total = parsePositiveAmount(amount);
    if (!total) return { splits: null, splitError: null };
    const included = splitInputs.filter((s) => s.isIncluded);
    try {
      const splits =
        splitMode === "PERCENTAGE"
          ? calculatePercentage(total, included)
          : calculateLock(total, included);
      return { splits, splitError: null };
    } catch (e) {
      const splitError = e instanceof UserFacingError ? tErrors(e.key, e.values) : t("splitError");
      return { splits: null, splitError };
    }
  }, [amount, splitInputs, splitMode, t, tErrors]);

  return { splitMode, splitInputs, splits, splitError, ...actions };
}

export type SplitInputActions = Pick<
  ReturnType<typeof useSplitInputs>,
  "changeMode" | "setIncluded" | "toggleLock" | "setAmount" | "setPercentage"
>;
