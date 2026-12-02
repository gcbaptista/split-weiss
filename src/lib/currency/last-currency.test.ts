import { afterEach, describe, expect, it, vi } from "vitest";

import { getLastCurrency, setLastCurrency } from "./last-currency";

function stubStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe("last currency", () => {
  it("is remembered per group", () => {
    stubStorage();
    setLastCurrency("g1", "JPY");
    expect(getLastCurrency("g1")).toBe("JPY");
    expect(getLastCurrency("g2")).toBeNull();
  });

  it("ignores unsupported stored values", () => {
    const store = stubStorage();
    store.set("splitweiss_last_currency_g1", "XYZ");
    expect(getLastCurrency("g1")).toBeNull();
  });

  it("returns null when storage is unavailable", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(getLastCurrency("g1")).toBeNull();
    expect(() => setLastCurrency("g1", "EUR")).not.toThrow();
  });
});
