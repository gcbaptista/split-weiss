/** @file Zod schemas for group and member input. */
import { z } from "zod";

import { currencySchema, errorKey, idSchema, nameSchema } from "./common";

export const MIN_PASSWORD_LENGTH = 4;

const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, errorKey("passwordTooShort"))
  .max(100, errorKey("passwordTooLong"));

export const createGroupSchema = z.object({
  creatorName: nameSchema,
  name: nameSchema,
  currency: currencySchema,
  emoji: z.string().max(16).optional(),
  password: z.union([z.literal(""), passwordSchema]).optional(),
});

export const updateGroupSchema = z.object({
  name: nameSchema.optional(),
  emoji: z.string().max(16).optional().nullable(),
  currency: currencySchema.optional(),
});

export const addMemberSchema = z.object({
  groupId: idSchema,
  name: nameSchema,
});

export const memberRefSchema = z.object({
  groupId: idSchema,
  memberId: idSchema,
});

export const renameMemberSchema = memberRefSchema.extend({ name: nameSchema });

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const verifyGroupPasswordSchema = z.object({
  groupId: idSchema,
  password: z.string().min(1, errorKey("passwordRequired")),
});

export const updateGroupPasswordSchema = z.object({
  password: passwordSchema.nullable(),
});
