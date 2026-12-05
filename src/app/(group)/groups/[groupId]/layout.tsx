import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AddExpenseDialog } from "@/components/expenses/add-expense-dialog";
import { MobileExpenseFAB } from "@/components/expenses/mobile-expense-fab";
import { GroupIdentityPicker } from "@/components/groups/group-identity-picker";
import { GroupNotFoundState } from "@/components/groups/group-not-found-state";
import { GroupTabs } from "@/components/groups/group-tabs";
import { GroupUnlockPrompt } from "@/components/groups/group-unlock-prompt";
import { MobileTabBar } from "@/components/groups/mobile-tab-bar";
import { RecentGroupTracker } from "@/components/groups/recent-group-tracker";
import { IosInstallPrompt } from "@/components/layout/ios-install-prompt";
import { GroupProvider } from "@/contexts/group-context";
import { getGroupRequestAccess } from "@/lib/group-access";
import { getRecentGroupIds } from "@/lib/recent-groups";

interface GroupLayoutProps {
  children: React.ReactNode;
  params: Promise<{ groupId: string }>;
}

export async function generateMetadata({
  params,
}: Pick<GroupLayoutProps, "params">): Promise<Metadata> {
  const { groupId } = await params;
  const access = await getGroupRequestAccess(groupId);
  return {
    ...(access.status === "authorized" && { title: access.group.name }),
    robots: { index: false, follow: false },
  };
}

export default async function GroupLayout({ children, params }: GroupLayoutProps) {
  const { groupId } = await params;
  const [access, t, tGroups, recentGroupIds] = await Promise.all([
    getGroupRequestAccess(groupId),
    getTranslations("common"),
    getTranslations("groups"),
    getRecentGroupIds(),
  ]);

  if (access.status === "not-found") return <GroupNotFoundState />;
  if (access.status === "locked") return <GroupUnlockPrompt groupId={groupId} />;
  if (access.status === "needs-identity")
    return <GroupIdentityPicker groupId={groupId} members={access.group.members} />;

  const group = access.group;
  const members = group.members;
  const defaultPayerId = access.currentMemberId ?? members[0]?.id;

  if (!defaultPayerId) return <GroupNotFoundState />;

  return (
    <GroupProvider
      groupId={groupId}
      groupCurrency={group.currency}
      members={members}
      currentMemberId={access.currentMemberId}
      defaultPayerId={defaultPayerId}
    >
      <div>
        {/* Updating the cookie from a server action makes Next re-render the whole
            route, so only do it when this group isn't already the most recent. */}
        {recentGroupIds[0] !== groupId && <RecentGroupTracker groupId={groupId} />}

        <div className="sticky top-0 z-10 -mx-4 bg-background px-4 pb-0 pt-1 md:-mx-6 md:px-6">
          <Link
            href="/groups"
            className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground sm:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
            {tGroups("backToGroups")}
          </Link>
          <div className="flex items-center justify-between gap-3 pb-4">
            <div className="min-w-0 flex items-center gap-3">
              {group.emoji && <span className="shrink-0 text-2xl sm:text-3xl">{group.emoji}</span>}
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold sm:text-2xl">{group.name}</h1>
                <p className="text-sm text-muted-foreground">
                  {group.currency} · {t("member", { count: group.members.length })}
                </p>
              </div>
            </div>
            <div className="hidden shrink-0 md:block">
              <AddExpenseDialog />
            </div>
          </div>
          <div className="hidden md:block">
            <GroupTabs groupId={groupId} />
          </div>
        </div>

        <IosInstallPrompt />

        {/* Room below the content on mobile to scroll past the tab bar and the add-expense FAB. */}
        <div className="pt-4 pb-40 md:pb-4">{children}</div>

        <MobileTabBar groupId={groupId} />

        <MobileExpenseFAB />
      </div>
    </GroupProvider>
  );
}
