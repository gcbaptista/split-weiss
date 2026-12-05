import Decimal from "decimal.js";
import { useState } from "react";

import { calculateLock, calculatePercentage, type SplitResult } from "@/lib/splitting";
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
  initialExpense?: ExpenseWithSplitsClient;
  errorMessage: string;
  genericErrorMessage: string;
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

export function useSplitInputs({
  members,
  initialExpense,
  errorMessage,
  genericErrorMessage,
}: UseSplitInputsOptions) {
  const [splitMode, setSplitMode] = useState<SplitMode>(
    (initialExpense?.splitMode as SplitMode) ?? "LOCK"
  );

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

  function handleModeChange(newMode: SplitMode) {
    if (newMode === "PERCENTAGE") {
      setSplitInputs((prev) => {
        const included = prev.filter((s) => s.isIncluded);
        const n = included.length || prev.length;
        const base = new Decimal(100).div(n).toDecimalPlaces(2, Decimal.ROUND_DOWN);
        const remainder = new Decimal(100).minus(base.times(n - 1));
        let idx = 0;
        return prev.map((s) => {
          if (!s.isIncluded) return { ...s, percentage: "", isLocked: false };
          const pct = idx === n - 1 ? remainder : base;
          idx++;
          return { ...s, percentage: pct.toString(), isLocked: false };
        });
      });
    }
    setSplitMode(newMode);
  }

  function computeSplits(watchAmount: string): {
    splits: SplitResult[] | null;
    splitError: string | null;
  } {
    const total = parsePositiveAmount(watchAmount);
    if (!total) return { splits: null, splitError: null };
    try {
      let result;
      if (splitMode === "PERCENTAGE") {
        const includedInputs = splitInputs
          .filter((s) => s.isIncluded)
          .map((s) => ({ userId: s.userId, percentage: s.percentage, isLocked: s.isLocked }));
        if (includedInputs.length === 0) return { splits: null, splitError: errorMessage };
        result = calculatePercentage(total, includedInputs);
      } else {
        const includedInputs = splitInputs
          .filter((s) => s.isIncluded)
          .map((s) => ({ userId: s.userId, amount: s.amount, isLocked: s.isLocked }));
        if (includedInputs.length === 0) return { splits: null, splitError: errorMessage };
        result = calculateLock(total, includedInputs);
      }
      return { splits: result, splitError: null };
    } catch (e) {
      return { splits: null, splitError: e instanceof Error ? e.message : genericErrorMessage };
    }
  }

  return {
    splitMode,
    splitInputs,
    setSplitInputs,
    handleModeChange,
    computeSplits,
  };
}
