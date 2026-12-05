"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionResult } from "@/types/api";
import type { ExpenseAuditLogEntry } from "@/types/audit";

type AuditAction = ExpenseAuditLogEntry["action"];

const ACTION_STYLES = {
  CREATED: {
    label: "created",
    className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  },
  UPDATED: {
    label: "updated",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  },
  DELETED: { label: "deleted", className: "bg-destructive/10 text-destructive" },
  REVERTED: {
    label: "reverted",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
  },
} as const satisfies Record<AuditAction, { label: string; className: string }>;

export function AuditActionBadge({ action }: { action: AuditAction }) {
  const ta = useTranslations("audit");
  const style = ACTION_STYLES[action];
  return <Badge className={style.className}>{ta(style.label)}</Badge>;
}

type LoadState = { entries: ExpenseAuditLogEntry[] } | { error: string } | null;

/**
 * Loads audit entries with `load` (keep it stable with useCallback) and reloads on `reload()`.
 * A response for an outdated request is ignored.
 */
export function useAuditEntries(load: () => Promise<ActionResult<ExpenseAuditLogEntry[]>>) {
  const tc = useTranslations("common");
  const [state, setState] = useState<LoadState>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load()
      .then((result) => {
        if (!isCurrent) return;
        setState(result.error !== undefined ? { error: result.error } : { entries: result.data });
      })
      .catch(() => isCurrent && setState({ error: tc("failedToLoadHistory") }));
    return () => {
      isCurrent = false;
    };
  }, [load, version, tc]);

  return { state, reload: () => setVersion((v) => v + 1) };
}

/** The loading, error and empty states around a list of audit entries. */
export function AuditEntries({
  state,
  children,
}: {
  state: LoadState;
  children: (entries: ExpenseAuditLogEntry[]) => ReactNode;
}) {
  const tc = useTranslations("common");
  if (state === null) {
    return (
      <>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </>
    );
  }
  if ("error" in state) return <p className="text-sm text-destructive">{state.error}</p>;
  if (state.entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{tc("noHistoryFound")}</p>;
  }
  return <>{children(state.entries)}</>;
}
