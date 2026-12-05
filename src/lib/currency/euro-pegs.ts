/** @file Fixed rates for legacy currencies replaced by the euro. */
/**
 * Currencies replaced by the euro, at their irrevocable conversion rate (units
 * per 1 EUR). The rates API stops quoting them after the changeover.
 */
const EURO_PEGS: Record<string, number> = {
  BGN: 1.95583, // Bulgaria, 2026-01-01
};

/** Fills in missing euro-pegged currencies from the EUR rate. Rates are units per 1 `base`. */
export function withEuroPegs(base: string, rates: Record<string, number>): Record<string, number> {
  const eurPerBase = base === "EUR" ? 1 : rates.EUR;
  if (eurPerBase === undefined) return rates;
  const filled = { ...rates };
  for (const [code, perEur] of Object.entries(EURO_PEGS)) {
    if (code !== base && filled[code] === undefined) filled[code] = eurPerBase * perEur;
  }
  return filled;
}
