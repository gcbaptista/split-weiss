/** @file Zod schema for settlement input. */
import { z } from "zod";

import {
  currencySchema,
  dateStringSchema,
  errorKey,
  idSchema,
  positiveAmountSchema,
} from "./common";

export const createSettlementSchema = z
  .object({
    groupId: idSchema,
    fromUserId: idSchema,
    toUserId: idSchema,
    amount: positiveAmountSchema,
    currency: currencySchema,
    date: dateStringSchema,
    note: z.string().trim().max(500, errorKey("noteTooLong")).optional(),
  })
  .refine((s) => s.fromUserId !== s.toUserId, {
    message: errorKey("selfSettlement"),
    path: ["toUserId"],
  });
