"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { deleteExpense } from "@/app/actions/expense.actions";
import { revertExpense } from "@/app/actions/expense-audit.actions";
import { EmptyState } from "@/components/shared/empty-state";
import { useGroupContext } from "@/contexts/group-context";
import { useExpenseFilters } from "@/hooks/use-expense-filters";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import type { ExpenseWithSplitsClient } from "@/types/database";

import { AddExpenseDialog } from "./add-expense-dialog";
import { ExpenseAuditLogDialog } from "./expense-audit-log-dialog";
import { ExpenseFilterPanel } from "./expense-filter-panel";
import { ExpenseGroupList } from "./expense-group-list";
import { ExpenseItem } from "./expense-item";

interface ExpenseListProps {
  expenses: ExpenseWithSplitsClient[];
  convertedAmounts: Record<string, string>;
}

type OpenDialog = {
  kind: "edit" | "duplicate" | "history";
  expense: ExpenseWithSplitsClient;
} | null;

export function ExpenseList({ expenses, convertedAmounts }: ExpenseListProps) {
  const { members, groupCurrency, currentMemberId } = useGroupContext();
  const t = useTranslations("expenses");
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const closeDialog = (open: boolean) => !open && setDialog(null);

  const { hiddenIds, deleteItem } = useUndoableDelete({
    remove: (e: ExpenseWithSplitsClient) => deleteExpense(e.id),
    restore: (_e, removed) => revertExpense(removed.auditLogId),
    deletedMessage: t("expenseDeleted"),
  });
  const shownExpenses = useMemo(
    () => expenses.filter((e) => !hiddenIds.has(e.id)),
    [expenses, hiddenIds]
  );
  const list = useExpenseFilters({
    expenses: shownExpenses,
    currentMemberId,
    groupCurrency,
    convertedAmounts,
  });

  if (expenses.length === 0) {
    return (
      <EmptyState icon="🧾" title={t("noExpenses")} description={t("noExpensesDescription")} />
    );
  }

  const renderItem = (expense: ExpenseWithSplitsClient) => (
    <ExpenseItem
      key={expense.id}
      expense={expense}
      currentMemberId={currentMemberId}
      groupCurrency={groupCurrency}
      convertedAmount={convertedAmounts[expense.id]}
      onEdit={() => setDialog({ kind: "edit", expense })}
      onDuplicate={() => setDialog({ kind: "duplicate", expense })}
      onHistory={() => setDialog({ kind: "history", expense })}
      onDelete={() => deleteItem(expense)}
    />
  );

  return (
    <>
      <ExpenseFilterPanel
        members={members}
        currentMemberId={currentMemberId}
        currencies={list.currencies}
        filters={list.filters}
        onFiltersChange={list.updateFilters}
        onClearFilters={list.clearFilters}
        activeFilterCount={list.activeFilterCount}
        sortBy={list.sortBy}
        onSortByChange={list.setSortBy}
        groupBy={list.groupBy}
        onGroupByChange={list.setGroupBy}
      />

      {list.visibleExpenses.length === 0 ? (
        <EmptyState icon="🔎" title={t("noMatching")} description={t("noMatchingDescription")} />
      ) : list.groupedExpenses && list.groupBy !== "none" ? (
        <ExpenseGroupList
          groups={list.groupedExpenses}
          groupBy={list.groupBy}
          members={members}
          renderItem={renderItem}
        />
      ) : (
        <ul className="space-y-2">{list.visibleExpenses.map(renderItem)}</ul>
      )}

      {dialog?.kind === "edit" && (
        <AddExpenseDialog expense={dialog.expense} open onOpenChange={closeDialog} />
      )}
      {dialog?.kind === "duplicate" && (
        <AddExpenseDialog templateExpense={dialog.expense} open onOpenChange={closeDialog} />
      )}
      <ExpenseAuditLogDialog
        expenseId={dialog?.kind === "history" ? dialog.expense.id : null}
        expenseTitle={dialog?.kind === "history" ? dialog.expense.title : ""}
        onOpenChange={closeDialog}
      />
    </>
  );
}
