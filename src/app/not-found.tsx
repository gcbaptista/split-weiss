import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

/** 404 for unmatched routes and notFound() calls outside the group routes. */
export default async function NotFound() {
  const t = await getTranslations("notFound");

  return (
    <main className="container mx-auto max-w-5xl px-4 py-24 md:px-6">
      <EmptyState
        icon="🔎"
        title={t("pageTitle")}
        description={t("pageDescription")}
        action={<Button render={<Link href="/" />}>{t("goHome")}</Button>}
      />
    </main>
  );
}
