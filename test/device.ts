// The current request's cookies, shared by the next/headers mock and the tests.
export const cookieJar = new Map<string, string>();

/** Switches the "current device": a different token is a different browser. */
export function actAsDevice(token: string | null) {
  cookieJar.clear();
  if (token) cookieJar.set("split-weiss-device-token", token);
}
