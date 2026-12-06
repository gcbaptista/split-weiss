"use client";
import { Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { getExpenseAuditLog, revertExpense } from "@/app/actions/expense-audit.actions";
import { AuditActionBadge, AuditEntries, useAuditEntries } from "@/components/audit/audit-log";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDay } from "@/lib/dates";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  ExpenseAuditLogEntry,
  ExpenseDelta,
  ExpenseStateSnapshot,
  SplitMode,
} from "@/types/audit";

interface Props {
  expenseId: string | null;
  expenseTitle: string;
  onOpenChange: (open: boolean) => void;
}

function DiffRow({ label, before, after }: { label: string; before: string; after: string }) {
  if (before === after) return null;
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span>
        <span className="line-through text-muted-foreground mr-2">{before}</span>
        <span>{after}</span>
      </span>
    </div>
  );
}

function splitsSummary(splits: ExpenseStateSnapshot["splits"]) {
  return splits.map((s) => `${s.userName}: ${s.amount}`).join(", ");
}

/** The split mode as the expense form labels it. */
function useSplitModeLabel() {
  const t = useTranslations("expenses");
  return (mode: SplitMode) => (mode === "LOCK" ? t("splitModeAmount") : "%");
}

function SnapshotSummary({ state }: { state: ExpenseStateSnapshot }) {
  const locale = useLocale();
  const t = useTranslations("expenses");
  const splitModeLabel = useSplitModeLabel();
  return (
    <p className="text-sm text-muted-foreground">
      {formatCurrency(state.amount, state.currency, locale)} · {splitModeLabel(state.splitMode)} ·{" "}
      {t("paidBy")} {state.payerName}
    </p>
  );
}

function DeltaContent({ delta }: { delta: ExpenseDelta }) {
  const locale = useLocale();
  const splitModeLabel = useSplitModeLabel();
  const ta = useTranslations("audit");
  const hasChanges =
    delta.title ||
    delta.amount ||
    delta.currency ||
    delta.payerName ||
    delta.splitMode ||
    delta.date ||
    delta.splits;

  if (!hasChanges) {
    return <p className="text-sm text-muted-foreground">{ta("noVisibleChanges")}</p>;
  }

  return (
    <div className="space-y-1">
      {delta.title && (
        <DiffRow label={ta("descriptionLabel")} before={delta.title.from} after={delta.title.to} />
      )}
      {delta.amount && (
        <DiffRow label={ta("amountLabel")} before={delta.amount.from} after={delta.amount.to} />
      )}
      {delta.currency && (
        <DiffRow
          label={ta("currencyLabel")}
          before={delta.currency.from}
          after={delta.currency.to}
        />
      )}
      {delta.payerName && (
        <DiffRow
          label={ta("paidByLabel")}
          before={delta.payerName.from}
          after={delta.payerName.to}
        />
      )}
      {delta.splitMode && (
        <DiffRow
          label={ta("splitModeLabel")}
          before={splitModeLabel(delta.splitMode.from)}
          after={splitModeLabel(delta.splitMode.to)}
        />
      )}
      {delta.date && (
        <DiffRow
          label={ta("dateLabel")}
          before={formatDay(delta.date.from, locale)}
          after={formatDay(delta.date.to, locale)}
        />
      )}
      {delta.splits && (
        <DiffRow
          label={ta("splitsLabel")}
          before={splitsSummary(delta.splits.from)}
          after={splitsSummary(delta.splits.to)}
        />
      )}
    </div>
  );
}

function EntryContent({ entry }: { entry: ExpenseAuditLogEntry }) {
  const ta = useTranslations("audit");
  const snapshot = entry.snapshot;

  if (snapshot.action === "CREATED") {
    return <p className="text-sm text-muted-foreground">{ta("expenseCreated")}</p>;
  }

  if (snapshot.action === "DELETED") {
    return <SnapshotSummary state={snapshot.state} />;
  }

  if (snapshot.action === "REVERTED") {
    const delta = snapshot.delta;
    const hasChanges =
      delta.title ||
      delta.amount ||
      delta.currency ||
      delta.payerName ||
      delta.splitMode ||
      delta.date ||
      delta.splits;
    if (!hasChanges) {
      return <p className="text-sm text-muted-foreground">{ta("revertedToPrevious")}</p>;
    }
    return <DeltaContent delta={delta} />;
  }

  return <DeltaContent delta={snapshot.delta} />;
}

function ExpenseAuditLogContent({ expenseId }: { expenseId: string }) {
  const locale = useLocale();
  const tc = useTranslations("common");
  const ta = useTranslations("audit");
  const [reverting, setReverting] = useState<string | null>(null);
  const load = useCallback(() => getExpenseAuditLog(expenseId), [expenseId]);
  const { state, reload } = useAuditEntries(load);

  async function handleRevert(entryId: string) {
    setReverting(entryId);
    const result = await revertExpense(entryId);
    setReverting(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(tc("reverted"));
    reload();
  }

  return (
    <div className="px-4 pb-4 space-y-4">
      <AuditEntries state={state}>
        {(entries) =>
          entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  {entry.actor && <span className="text-sm font-medium">{entry.actor.name}</span>}
                  <AuditActionBadge action={entry.action} />
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(entry.createdAt, locale)}
                </span>
              </div>
              <EntryContent entry={entry} />
              {(entry.action === "UPDATED" || entry.action === "DELETED") && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  disabled={reverting !== null}
                  onClick={() => handleRevert(entry.id)}
                  aria-label={ta("revertChange")}
                >
                  <Undo2 className={cn("h-4 w-4", reverting === entry.id && "animate-spin")} />
                </Button>
              )}
            </div>
          ))
        }
      </AuditEntries>
    </div>
  );
}

export function ExpenseAuditLogDialog({ expenseId, expenseTitle, onOpenChange }: Props) {
  const tc = useTranslations("common");
  return (
    <Sheet open={!!expenseId} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{tc("historyTitle", { title: expenseTitle })}</SheetTitle>
        </SheetHeader>
        {expenseId ? <ExpenseAuditLogContent key={expenseId} expenseId={expenseId} /> : null}
      </SheetContent>
    </Sheet>
  );
}
