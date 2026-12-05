/** @file Zod schemas for group and member input. */
import { z } from "zod";

import { currencySchema, idSchema, memberNameSchema } from "./common";

export const createGroupSchema = z.object({
  creatorName: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(100),
  currency: currencySchema,
  emoji: z.string().max(16).optional(),
  password: z
    .string()
    .max(100)
    .optional()
    .refine((val) => !val || val.length >= 4, {
      message: "Password must be at least 4 characters",
    }),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  emoji: z.string().max(16).optional().nullable(),
  currency: currencySchema.optional(),
});

export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

export const addMemberSchema = z.object({
  groupId: idSchema,
  name: memberNameSchema,
});

export const memberRefSchema = z.object({
  groupId: idSchema,
  memberId: idSchema,
});

export const renameMemberSchema = memberRefSchema.extend({ name: memberNameSchema });

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const verifyGroupPasswordSchema = z.object({
  groupId: idSchema,
  password: z.string().min(1),
});

export const updateGroupPasswordSchema = z.object({
  password: z.string().min(4).max(100).optional().nullable(),
});

export type VerifyGroupPasswordInput = z.infer<typeof verifyGroupPasswordSchema>;
export type UpdateGroupPasswordInput = z.infer<typeof updateGroupPasswordSchema>;
