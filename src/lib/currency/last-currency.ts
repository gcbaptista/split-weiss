/** @file Remembers on this device the last currency used per group (localStorage). */
import { CURRENCIES, type Currency } from "./constants";

const storageKey = (groupId: string) => `splitweiss_last_currency_${groupId}`;

/** Last currency this device used for an expense in the group, if any. */
export function getLastCurrency(groupId: string): Currency | null {
  try {
    const stored = localStorage.getItem(storageKey(groupId));
    return CURRENCIES.find((c) => c === stored) ?? null;
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
    return null;
  }
}

export function setLastCurrency(groupId: string, currency: string): void {
  try {
    localStorage.setItem(storageKey(groupId), currency);
  } catch {
    // Not remembering the currency is fine.
  }
}
