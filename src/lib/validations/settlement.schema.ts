/** @file Zod schema for settlement input. */
import { z } from "zod";

import { currencySchema, dateStringSchema, idSchema, positiveAmountSchema } from "./common";

export const createSettlementSchema = z
  .object({
    groupId: idSchema,
    fromUserId: idSchema,
    toUserId: idSchema,
    amount: positiveAmountSchema,
    currency: currencySchema,
    date: dateStringSchema,
    note: z.string().trim().max(500).optional(),
  })
  .refine((s) => s.fromUserId !== s.toUserId, {
    message: "Can't settle with yourself",
    path: ["toUserId"],
  });

export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
