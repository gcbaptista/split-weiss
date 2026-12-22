import { createTranslator } from "next-intl";
import { afterAll, beforeEach, vi } from "vitest";

import { db } from "@/lib/db";

import { actAsDevice } from "./device";

// What Next.js provides at request time, so server actions can run in plain Node.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const { cookieJar, requestHeaders } = await import("./device");
  return {
    headers: async () => new Headers([...requestHeaders]),
    cookies: async () => ({
      get: (name: string) => {
        const value = cookieJar.get(name);
        return value === undefined ? undefined : { name, value };
      },
      set: (name: string, value: string) => void cookieJar.set(name, value),
      delete: (name: string) => void cookieJar.delete(name),
    }),
  };
});
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => {
    const { cookieJar } = await import("./device");
    const locale = cookieJar.get("locale") ?? "en";
    const { default: messages } = await import(`../src/messages/${locale}.json`);
    return createTranslator({ locale, messages, namespace });
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => void task() }));

beforeEach(async () => {
  actAsDevice(null);
  await db.$executeRawUnsafe(
    'TRUNCATE "ExpenseSplit", "ExpenseAuditLog", "Expense", "Settlement", "GroupAuditLog", "DeviceAccess", "GroupMember", "Group" CASCADE'
  );
});

afterAll(async () => {
  await db.$disconnect();
});
