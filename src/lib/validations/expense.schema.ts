/** @file Zod schemas for expense create/update input. */
import { z } from "zod";

import {
  currencySchema,
  dateStringSchema,
  errorKey,
  idSchema,
  nonNegativeAmountSchema,
  percentageSchema,
  positiveAmountSchema,
} from "./common";

const TITLE_LENGTH = errorKey("titleLength");

const splitEntrySchema = z.object({
  userId: idSchema,
  amount: nonNegativeAmountSchema.optional(),
  percentage: percentageSchema.optional(),
  isLocked: z.boolean().optional(),
});

export const createExpenseSchema = z
  .object({
    groupId: idSchema,
    title: z.string().trim().min(1, TITLE_LENGTH).max(200, TITLE_LENGTH),
    amount: positiveAmountSchema,
    currency: currencySchema,
    splitMode: z.enum(["PERCENTAGE", "LOCK"]),
    excludeFromBalances: z.boolean(),
    payerId: idSchema,
    date: dateStringSchema,
    splits: z.array(splitEntrySchema).max(200),
  })
  .refine((e) => new Set(e.splits.map((s) => s.userId)).size === e.splits.length, {
    message: errorKey("duplicateSplitPerson"),
    path: ["splits"],
  });

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
