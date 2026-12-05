/**
 * @file Zod primitives shared by every schema: ids, names, amounts, percentages, dates, currencies.
 */
import "@/lib/zod-config";

import Decimal from "decimal.js";
import { z } from "zod";

import { CURRENCIES } from "@/lib/currency/constants";

export const idSchema = z.string().trim().min(1).max(64);

const NAME_LENGTH = "Name must be 1-100 characters";
export const memberNameSchema = z.string().trim().min(1, NAME_LENGTH).max(100, NAME_LENGTH);

// Accepts "12", "12.5", "12." and ".5"; no signs or exponents.
const DECIMAL_RE = /^(\d{1,10}(\.\d*)?|\.\d+)$/;

/**
 * Rounded to 2 decimals (half-up) for the Decimal(12, 2) columns. Converted
 * amounts such as settle-up debts carry more decimals.
 */
export const nonNegativeAmountSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, "Enter a valid amount")
  .transform((v) => new Decimal(v).toFixed(2, Decimal.ROUND_HALF_UP));

export const positiveAmountSchema = nonNegativeAmountSchema.refine(
  (v) => new Decimal(v).greaterThan(0),
  "Must be positive"
);

export const percentageSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, "Enter a valid percentage")
  .refine((v) => new Decimal(v).lessThanOrEqualTo(100), "Percentage can't exceed 100");

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((v) => {
    // Round-trip, because Date rolls impossible dates over (Feb 31 → Mar 3).
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Invalid date");

export const currencySchema = z.enum(CURRENCIES as [string, ...string[]]);
