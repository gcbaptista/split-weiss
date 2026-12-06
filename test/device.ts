// The current request's cookies, shared by the next/headers mock and the tests.
export const cookieJar = new Map<string, string>();
/** The current request's headers (e.g. `x-forwarded-for` to act as another client). */
export const requestHeaders = new Map<string, string>();

/** Switches the "current device": a different token is a different browser. */
export function actAsDevice(token: string | null) {
  cookieJar.clear();
  requestHeaders.clear();
  if (token) cookieJar.set("split-weiss-device-token", token);
}

/** Makes the following requests come from `ip`. */
export function actFromIp(ip: string) {
  requestHeaders.set("x-forwarded-for", ip);
}
