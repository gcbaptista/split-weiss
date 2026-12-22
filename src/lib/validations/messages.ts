/** @file Text of a validation issue, for form fields and action results. */
import type { ErrorKey, ErrorValues } from "@/lib/errors";

import { MIN_PASSWORD_LENGTH } from "./group.schema";

interface ErrorTranslator {
  (key: ErrorKey, values?: ErrorValues): string;
  has: (key: ErrorKey) => boolean;
}

/**
 * Schemas use an `ErrorKey` as the message. Issues without one carry Zod's own English text, which
 * is replaced by a generic message.
 */
export function validationMessage(t: ErrorTranslator, message: string | undefined): string {
  const key = message as ErrorKey | undefined;
  return key && t.has(key) ? t(key, { minPasswordLength: MIN_PASSWORD_LENGTH }) : t("invalidInput");
}
