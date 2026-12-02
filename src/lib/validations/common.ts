import Decimal from "decimal.js";
import { z } from "zod";

import { CURRENCIES } from "@/lib/currency/constants";

/** Non-empty id (cuid). */
export const idSchema = z.string().trim().min(1).max(64);

/** Plain non-negative decimal: "12", "12.5", "12.", ".5" — no signs/exponents. */
const DECIMAL_RE = /^(\d{1,10}(\.\d*)?|\.\d+)$/;

/**
 * Non-negative money amount as a string, normalised to 2 decimals (half-up) so
 * it fits the Decimal(12, 2) columns. Converted amounts (e.g. settle-up debts)
 * can carry more decimals; they are rounded rather than rejected.
 */
export const nonNegativeAmountSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, "Enter a valid amount")
  .transform((v) => new Decimal(v).toFixed(2, Decimal.ROUND_HALF_UP));

/** Positive money amount (> 0 after rounding to 2 decimals). */
export const positiveAmountSchema = nonNegativeAmountSchema.refine(
  (v) => new Decimal(v).greaterThan(0),
  "Must be positive"
);

/** Percentage between 0 and 100. */
export const percentageSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, "Enter a valid percentage")
  .refine((v) => new Decimal(v).lessThanOrEqualTo(100), "Percentage can't exceed 100");

/** Calendar date as YYYY-MM-DD that parses to a real date. */
export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), "Invalid date");

/** One of the supported ISO 4217 currency codes. */
export const currencySchema = z.enum(CURRENCIES as [string, ...string[]]);
