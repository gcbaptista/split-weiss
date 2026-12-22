/**
 * @file Zod primitives shared by every schema: ids, names, amounts, percentages, dates, currencies.
 */
import "@/lib/zod-config";

import Decimal from "decimal.js";
import { z } from "zod";

import { CURRENCIES } from "@/lib/currency/constants";
import type { ErrorKey } from "@/lib/errors";

export const idSchema = z.string().trim().min(1).max(64);

/** Types a schema message as the key of its text in `errors` (see `validationMessage`). */
export const errorKey = (key: ErrorKey) => key;

const NAME_LENGTH = errorKey("nameLength");
export const nameSchema = z.string().trim().min(1, NAME_LENGTH).max(100, NAME_LENGTH);

// Accepts "12", "12.5", "12." and ".5"; no signs or exponents.
const DECIMAL_RE = /^(\d{1,10}(\.\d*)?|\.\d+)$/;

/**
 * Rounded to 2 decimals (half-up) for the Decimal(12, 2) columns. Converted
 * amounts such as settle-up debts carry more decimals.
 */
export const nonNegativeAmountSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, errorKey("amountInvalid"))
  .transform((v) => new Decimal(v).toFixed(2, Decimal.ROUND_HALF_UP));

export const positiveAmountSchema = nonNegativeAmountSchema.refine(
  (v) => new Decimal(v).greaterThan(0),
  errorKey("amountNotPositive")
);

export const percentageSchema = z
  .string()
  .trim()
  .regex(DECIMAL_RE, errorKey("percentageInvalid"))
  .refine((v) => new Decimal(v).lessThanOrEqualTo(100), errorKey("percentageTooHigh"));

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, errorKey("dateInvalid"))
  .refine((v) => {
    // Round-trip, because Date rolls impossible dates over (Feb 31 → Mar 3).
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, errorKey("dateInvalid"));

export const currencySchema = z.enum(CURRENCIES as [string, ...string[]]);
