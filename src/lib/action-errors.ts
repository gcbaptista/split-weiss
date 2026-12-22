/** @file Failed action results, with the error text in the language of the request. */
import "server-only";

import { getTranslations } from "next-intl/server";
import type { ZodError } from "zod";

import { type ErrorKey, type ErrorValues, UserFacingError } from "@/lib/errors";
import { validationMessage } from "@/lib/validations/messages";

type ActionFailure = { error: string };

export async function actionError(key: ErrorKey, values?: ErrorValues): Promise<ActionFailure> {
  const t = await getTranslations("errors");
  return { error: t(key, values) };
}

/** The first issue of a failed `safeParse`. */
export async function validationError(error: ZodError): Promise<ActionFailure> {
  const t = await getTranslations("errors");
  return { error: validationMessage(t, error.issues[0]?.message) };
}

/** For `catch` blocks: a `UserFacingError`'s own text, else `fallback` (the error is logged). */
export async function caughtError(
  error: unknown,
  fallback: ErrorKey,
  context: string
): Promise<ActionFailure> {
  if (error instanceof UserFacingError) return actionError(error.key, error.values);
  console.error(`${context} failed`, error);
  return actionError(fallback);
}
