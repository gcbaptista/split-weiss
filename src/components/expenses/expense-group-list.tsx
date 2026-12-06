"use client";

import { useLocale } from "next-intl";
import type { ReactNode } from "react";

import { addDays, formatDay } from "@/lib/dates";
import type { GroupBy } from "@/lib/expenses/filters";
import type { MemberSummary } from "@/types/database";

function groupLabel(
  key: string,
  groupBy: Exclude<GroupBy, "none">,
  members: MemberSummary[],
  locale: string
) {
  switch (groupBy) {
    case "payer":
      return members.find((m) => m.id === key)?.name ?? key;
    case "day":
      return formatDay(key, locale, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    case "month":
      return formatDay(`${key}-01`, locale, { year: "numeric", month: "long" });
    case "week":
      return `${formatDay(key, locale, { month: "short", day: "numeric" })} – ${formatDay(addDays(key, 6), locale, { month: "short", day: "numeric", year: "numeric" })}`;
  }
}

interface ExpenseGroupListProps<E> {
  groups: Map<string, E[]>;
  groupBy: Exclude<GroupBy, "none">;
  members: MemberSummary[];
  renderItem: (expense: E) => ReactNode;
}

export function ExpenseGroupList<E>({
  groups,
  groupBy,
  members,
  renderItem,
}: ExpenseGroupListProps<E>) {
  const locale = useLocale();
  return (
    <div className="space-y-6">
      {[...groups].map(([key, items]) => (
        <section key={key}>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {groupLabel(key, groupBy, members, locale)}
          </h3>
          <ul className="space-y-2">{items.map(renderItem)}</ul>
        </section>
      ))}
    </div>
  );
}
