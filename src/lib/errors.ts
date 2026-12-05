/**
 * @file `UserFacingError` and the conversion of any error into a message safe for action results.
 */
/** An error whose message is safe to show the user. Anything else is logged and replaced. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export function toActionErrorMessage(error: unknown, fallback: string, context: string): string {
  if (error instanceof UserFacingError) return error.message;
  console.error(`${context} failed`, error);
  return fallback;
}
