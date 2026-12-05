/** @file Zod schemas for expense create/update input. */
import { z } from "zod";

import {
  currencySchema,
  dateStringSchema,
  idSchema,
  nonNegativeAmountSchema,
  percentageSchema,
  positiveAmountSchema,
} from "./common";

export const splitEntrySchema = z.object({
  userId: idSchema,
  amount: nonNegativeAmountSchema.optional(),
  percentage: percentageSchema.optional(),
  isLocked: z.boolean().optional(),
});

export const createExpenseSchema = z
  .object({
    groupId: idSchema,
    title: z.string().trim().min(1).max(200),
    amount: positiveAmountSchema,
    currency: currencySchema,
    splitMode: z.enum(["PERCENTAGE", "LOCK"]),
    excludeFromBalances: z.boolean(),
    payerId: idSchema,
    date: dateStringSchema,
    splits: z.array(splitEntrySchema).max(200),
  })
  .refine((e) => new Set(e.splits.map((s) => s.userId)).size === e.splits.length, {
    message: "Each person can only appear once in the split",
    path: ["splits"],
  });

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type SplitEntryInput = z.infer<typeof splitEntrySchema>;
