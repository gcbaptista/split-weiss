/**
 * @file Calendar days as YYYY-MM-DD. Stored dates are days at UTC midnight; a day the user picks
 * starts from their local today.
 */
import { formattingLocale } from "@/i18n/config";

/** The calendar day of a stored date. */
export const dayKey = (date: Date | string) => new Date(date).toISOString().slice(0, 10);

/** Today's date in the user's local time zone, as YYYY-MM-DD. */
export function todayLocalDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Formats a stored day (a Date at UTC midnight, or YYYY-MM-DD) without shifting it to local time. */
export function formatDay(
  date: Date | string,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  const d =
    typeof date === "string" && date.length === 10 ? new Date(`${date}T00:00:00Z`) : new Date(date);
  return d.toLocaleDateString(formattingLocale(locale), { ...options, timeZone: "UTC" });
}

/** The day `days` after `day` (YYYY-MM-DD). */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return dayKey(d);
}
