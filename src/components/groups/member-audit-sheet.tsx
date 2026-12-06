"use client";
import { useLocale, useTranslations } from "next-intl";
import { useCallback } from "react";

import { getMemberAuditLog } from "@/app/actions/expense-audit.actions";
import { AuditActionBadge, AuditEntries, useAuditEntries } from "@/components/audit/audit-log";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/utils";
import type { MemberSummary } from "@/types/database";

interface MemberAuditSheetProps {
  groupId: string;
  member: MemberSummary;
  onOpenChange: (open: boolean) => void;
}

/** The expense changes a member made. */
export function MemberAuditSheet({ groupId, member, onOpenChange }: MemberAuditSheetProps) {
  const locale = useLocale();
  const tc = useTranslations("common");
  const ta = useTranslations("audit");
  const load = useCallback(() => getMemberAuditLog(groupId, member.id), [groupId, member.id]);
  const { state } = useAuditEntries(load);

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{tc("historyTitle", { title: member.name })}</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-4 space-y-3">
          <AuditEntries state={state}>
            {(entries) =>
              entries.map((entry) => (
                <div key={entry.id} className="rounded-lg border p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate max-w-[180px]">
                        {entry.expense?.title ?? ta("deletedExpense")}
                      </span>
                      <AuditActionBadge action={entry.action} />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(entry.createdAt, locale)}
                    </span>
                  </div>
                  {entry.actor && (
                    <p className="text-xs text-muted-foreground">
                      {ta("byActor", { name: entry.actor.name })}
                    </p>
                  )}
                </div>
              ))
            }
          </AuditEntries>
        </div>
      </SheetContent>
    </Sheet>
  );
}
