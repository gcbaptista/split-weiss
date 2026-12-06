/** @file Small UI helpers: class names, date-time, decimal input and money formatting. */
import { type ClassValue, clsx } from "clsx";
import Decimal from "decimal.js";
import { twMerge } from "tailwind-merge";

import { formattingLocale } from "@/i18n/config";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Formats a date and time in `locale`, in the viewer's time zone. */
export function formatDateTime(date: string | Date, locale: string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString(formattingLocale(locale));
}

/**
 * Sanitize free-typed numeric input into a plain decimal string.
 * Treats "," as a decimal separator (common on non-US iOS keyboards, where
 * the decimal key inserts a comma instead of a period) and strips any other
 * non-digit characters, keeping only the first decimal point found.
 */
export function sanitizeDecimalInput(raw: string): string {
  return raw
    .replace(/,/g, ".")
    .replace(/[^0-9.]/g, "")
    .replace(/^(\d*\.?\d*).*$/, "$1");
}

/** Formats money for display, rounded half-up to 2 decimals in Decimal before Intl sees it. */
export function formatCurrency(amount: string | number, currency: string, locale: string): string {
  let rounded: Decimal;
  try {
    rounded = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } catch {
    return `0.00 ${currency}`;
  }
  if (!rounded.isFinite()) return `0.00 ${currency}`;
  try {
    return new Intl.NumberFormat(formattingLocale(locale), {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(rounded.toNumber());
  } catch {
    return `${rounded.toFixed(2)} ${currency}`;
  }
}
