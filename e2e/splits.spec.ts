import { expect, test } from "@playwright/test";

import { addMember, createGroup, openAddExpense } from "./helpers";

test("a 70/30 percentage split is saved as 70/30, and settling up clears the debt", async ({
  page,
}) => {
  const group = await createGroup(page, { name: "Percent trip", creator: "Alice" });
  await addMember(page, group, "Bob");

  const dialog = await openAddExpense(page, group);
  await dialog.getByLabel("Description").fill("Hotel");
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("100");
  await dialog.getByRole("tab", { name: "%" }).click();
  await dialog.getByRole("textbox", { name: "Percentage for Alice" }).fill("70");
  await expect(dialog.getByRole("textbox", { name: "Percentage for Bob" })).toHaveValue("30");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog).toBeHidden();

  await page.goto(`${group}/settlements`);
  await expect(page.getByText("€30.00").first()).toBeVisible();

  await page.getByRole("button", { name: "Settle up" }).first().click();
  await page.getByRole("button", { name: "Mark as settled" }).click();
  await expect(page.getByText("Settlement recorded!")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Settle up" })).toHaveCount(0);
});
