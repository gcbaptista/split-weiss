import { describe, expect, it } from "vitest";

import { extractGroupPath } from "./group-link";

describe("extractGroupPath", () => {
  it("reads the group path from a full URL", () => {
    expect(extractGroupPath("https://example.com/groups/abc123/balances?x=1")).toBe(
      "/groups/abc123"
    );
  });

  it("reads a bare path", () => {
    expect(extractGroupPath("  /groups/abc123 ")).toBe("/groups/abc123");
  });

  it("returns null for text without a group link", () => {
    expect(extractGroupPath("https://example.com/other")).toBeNull();
    expect(extractGroupPath("hello")).toBeNull();
  });
});
