import { type ClassValue, clsx } from "clsx";
import Decimal from "decimal.js";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format a date string or Date object using a fixed locale ("en-US") to avoid
 * server/client hydration mismatches caused by locale differences.
 */
/**
 * Format a date string or Date object using a fixed locale ("en-US") to avoid
 * server/client hydration mismatches caused by locale differences.
 */
export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", options);
}

/**
 * Format a date+time string or Date object using a fixed locale ("en-US").
 */
export function formatDateTime(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-US");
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
export function formatCurrency(amount: string | number, currency: string): string {
  let rounded: Decimal;
  try {
    rounded = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } catch {
    return `0.00 ${currency}`;
  }
  if (!rounded.isFinite()) return `0.00 ${currency}`;
  try {
    // Use a fixed locale to avoid server/client formatting mismatches.
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(rounded.toNumber());
  } catch {
    return `${rounded.toFixed(2)} ${currency}`;
  }
}

/** Today's date in the user's local time zone, as YYYY-MM-DD. */
export function todayLocalDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
