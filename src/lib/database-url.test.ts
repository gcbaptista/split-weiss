import { describe, expect, it } from "vitest";

import { getDatabaseUrl } from "./database-url";

const DATABASE_URL = "postgresql://u:p@production.example/db";
const PREVIEW_DATABASE_URL = "postgresql://u:p@preview.example/db";

describe("getDatabaseUrl", () => {
  it("uses the preview database on a Vercel preview", () => {
    const env = { VERCEL_ENV: "preview", DATABASE_URL, PREVIEW_DATABASE_URL };
    expect(getDatabaseUrl(env)).toBe(PREVIEW_DATABASE_URL);
  });

  it.each([undefined, ""])("refuses a preview whose database is %j", (value) => {
    const env = { VERCEL_ENV: "preview", DATABASE_URL, PREVIEW_DATABASE_URL: value };
    expect(() => getDatabaseUrl(env)).toThrow("PREVIEW_DATABASE_URL is not set");
  });

  it.each(["production", "development", undefined])(
    "uses DATABASE_URL when VERCEL_ENV is %s",
    (VERCEL_ENV) => {
      const env = { VERCEL_ENV, DATABASE_URL, PREVIEW_DATABASE_URL };
      expect(getDatabaseUrl(env)).toBe(DATABASE_URL);
    }
  );

  it("allows a missing DATABASE_URL outside previews, as in a build", () => {
    expect(getDatabaseUrl({})).toBeUndefined();
  });
});
