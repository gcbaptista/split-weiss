/**
 * An error whose message is safe and meant to be shown to the user (e.g. an
 * invalid split). Anything else is treated as internal: logged on the server
 * and replaced with a generic message, so database/driver details never leak.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

/** Message to return from a server action for an unknown thrown value. */
export function toActionErrorMessage(error: unknown, fallback: string, context: string): string {
  if (error instanceof UserFacingError) return error.message;
  console.error(`${context} failed`, error);
  return fallback;
}
