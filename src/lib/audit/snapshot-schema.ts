/** @file Zod schema that parses `ExpenseAuditLog.snapshot` JSON read from the database. */
import "@/lib/zod-config";

import { z } from "zod";

import type { ExpenseSnapshot } from "@/types/audit";

const split = z.object({
  userId: z.string(),
  userName: z.string(),
  amount: z.string(),
  percentage: z.string().nullable(),
  isLocked: z.boolean(),
});

const splitMode = z.enum(["PERCENTAGE", "LOCK"]);

const change = <T extends z.ZodType>(value: T) => z.object({ from: value, to: value });

const delta = z.object({
  title: change(z.string()).exactOptional(),
  amount: change(z.string()).exactOptional(),
  currency: change(z.string()).exactOptional(),
  splitMode: change(splitMode).exactOptional(),
  excludeFromBalances: change(z.boolean()).exactOptional(),
  date: change(z.string()).exactOptional(),
  payerId: change(z.string()).exactOptional(),
  payerName: change(z.string()).exactOptional(),
  splits: change(z.array(split)).exactOptional(),
});

const state = z.object({
  title: z.string(),
  amount: z.string(),
  currency: z.string(),
  splitMode,
  excludeFromBalances: z.boolean().exactOptional(),
  date: z.string(),
  payerId: z.string(),
  payerName: z.string(),
  splits: z.array(split),
});

/** Reads `ExpenseAuditLog.snapshot`, a JSON column the database doesn't check. */
export const expenseSnapshotSchema: z.ZodType<ExpenseSnapshot> = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CREATED") }),
  z.object({ action: z.literal("UPDATED"), delta }),
  z.object({ action: z.literal("DELETED"), state }),
  z.object({ action: z.literal("REVERTED"), delta }),
]);
