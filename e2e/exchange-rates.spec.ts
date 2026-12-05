import { expect, test } from "@playwright/test";
import { Client } from "pg";

import { addMember, createGroup, openAddExpense } from "./helpers";

// Cache rows are shared by every test. The other tests use EUR groups, so a CHF group keeps the
// rows this test seeds to itself. Old dates are cached forever, so nothing is fetched for DAY.
const BASE = "CHF";
const DAY = "2020-01-06";

async function seedRates(date: string, rates: Record<string, number>) {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `INSERT INTO "ExchangeRateCache" (id, "baseCurrency", date, rates, "fetchedAt")
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT ("baseCurrency", date) DO UPDATE SET rates = $4, "fetchedAt" = now()`,
      [`e2e-${BASE}-${date}`, BASE, date, JSON.stringify(rates)]
    );
  } finally {
    await db.end();
  }
}

test("a currency with no exchange rate blocks the totals instead of counting 1:1", async ({
  page,
}) => {
  // Neither the day nor "latest" has GBP. Seeded before any page needs them, so the pages read
  // these fresh rows instead of fetching real rates.
  await seedRates(DAY, { USD: 1.1 });
  await seedRates("latest", { USD: 1.1 });

  const group = await createGroup(page, { name: "Rates trip", creator: "Alice", currency: BASE });
  await addMember(page, group, "Bob");

  const dialog = await openAddExpense(page, group);
  await dialog.getByLabel("Description").fill("Taxi");
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("10");
  await dialog.getByRole("combobox", { name: "Currency" }).click();
  await page.getByRole("option", { name: /^GBP\b/ }).click();
  await dialog.getByLabel("Date").fill(DAY);
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog).toBeHidden();

  await page.goto(`${group}/settlements`);
  const alert = page.getByRole("alert").filter({ hasText: "Balances can't be calculated" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("GBP · 1/6/2020");
  await expect(page.getByRole("button", { name: "Settle up" })).toHaveCount(0);

  await page.goto(`${group}/balances`);
  await expect(alert).toBeVisible();

  await page.goto(group);
  await expect(page.getByText("£10.00").filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/≈/)).toHaveCount(0);

  // Only the latest rate has GBP: usable, but flagged as approximate. 10 GBP / 0.8 = CHF 12.50, half each.
  await seedRates("latest", { GBP: 0.8 });
  await page.goto(`${group}/settlements`);
  await expect(
    page.getByRole("status").filter({ hasText: "Values may be approximate" })
  ).toBeVisible();
  await expect(page.getByText(/CHF\s6\.25/).first()).toBeVisible();

  // The day's own rate: exact, no warning.
  await seedRates(DAY, { GBP: 0.8 });
  await page.reload();
  await expect(page.getByText(/CHF\s6\.25/).first()).toBeVisible();
  await expect(page.getByText("Values may be approximate")).toHaveCount(0);
});
