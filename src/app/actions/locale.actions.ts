/** @file Server action that stores the UI language in a cookie. */
"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { locales } from "@/i18n/config";
import { actionError } from "@/lib/action-errors";
import type { ActionResult } from "@/types/api";

const localeSchema = z.enum(locales);

/** Stores the language. Writing the cookie re-renders the page in it. */
export async function setLocale(locale: string): Promise<ActionResult> {
  const parsed = localeSchema.safeParse(locale);
  if (!parsed.success) return actionError("invalidInput");
  const cookieStore = await cookies();
  cookieStore.set("locale", parsed.data, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return { data: undefined };
}
