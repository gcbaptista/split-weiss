import { expect, test } from "@playwright/test";

import { createGroup, openAddExpense } from "./helpers";

test("undoing a deletion restores the expense exactly once", async ({ page }) => {
  const group = await createGroup(page, { name: "Undo trip", creator: "Alice" });

  const dialog = await openAddExpense(page, group);
  await dialog.getByLabel("Description").fill("Taxi");
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("10");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog).toBeHidden();

  const items = page.getByRole("listitem").filter({ hasText: "Taxi" });
  await expect(items).toHaveCount(1);

  await page.getByRole("button", { name: "Expense actions" }).first().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByText("Expense deleted")).toBeVisible();
  await expect(items).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).dblclick();
  await expect(page.getByText("Restored")).toBeVisible();
  await page.reload();
  await expect(items).toHaveCount(1);
});
