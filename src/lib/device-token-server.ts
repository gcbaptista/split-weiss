/** @file Reads and writes the device token cookie that identifies a browser. */
import { cookies } from "next/headers";

import { generateDeviceToken } from "@/lib/device-token";

const DEVICE_TOKEN_COOKIE = "split-weiss-device-token";

export async function getDeviceTokenFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(DEVICE_TOKEN_COOKIE)?.value ?? null;
}

export async function setDeviceTokenCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(DEVICE_TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/** This browser's device token, creating and storing one on first use. */
export async function ensureDeviceToken(): Promise<string> {
  const existing = await getDeviceTokenFromCookies();
  if (existing) return existing;
  const token = generateDeviceToken();
  await setDeviceTokenCookie(token);
  return token;
}
