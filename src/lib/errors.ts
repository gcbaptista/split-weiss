/**
 * @file Keys of the translated error texts (`errors` in `src/messages`) and `UserFacingError`, which
 * carries one.
 */
import type messages from "@/messages/en.json";

export type ErrorKey = keyof (typeof messages)["errors"];
export type ErrorValues = Record<string, string | number>;

/** An error the user may see, as the key of its text. Anything else is logged and replaced. */
export class UserFacingError extends Error {
  constructor(
    readonly key: ErrorKey,
    readonly values: ErrorValues = {}
  ) {
    super(key);
    this.name = "UserFacingError";
  }
}
