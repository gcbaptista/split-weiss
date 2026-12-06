import { AlertTriangle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { MissingRate } from "@/lib/currency/converter";
import { formatDay } from "@/lib/dates";

export function StaleRatesWarning({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-200"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

/** Shown in place of totals when some item has no exchange rate at all. */
export async function RatesUnavailable({ missing }: { missing: MissingRate[] }) {
  const [t, locale] = await Promise.all([getTranslations("common"), getLocale()]);
  return (
    <div
      role="alert"
      className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
    >
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {t("ratesUnavailableTitle")}
      </p>
      <p>{t("ratesUnavailableDescription")}</p>
      <ul className="list-inside list-disc">
        {missing.map((m) => (
          <li key={`${m.currency}:${m.date}`}>
            {m.currency} · {formatDay(m.date, locale)}
          </li>
        ))}
      </ul>
    </div>
  );
}
