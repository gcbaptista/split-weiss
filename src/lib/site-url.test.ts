import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSiteUrl } from "./site-url";

describe("getSiteUrl", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", undefined);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "app.example");
    vi.stubEnv("VERCEL_BRANCH_URL", "app-git-branch.example");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is the production domain in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(getSiteUrl()).toBe("https://app.example");
  });

  it("is the branch domain on a preview, where the preview's groups exist", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getSiteUrl()).toBe("https://app-git-branch.example");
  });

  it("prefers the explicit URL", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://custom.example/");
    expect(getSiteUrl()).toBe("https://custom.example");
  });
});
