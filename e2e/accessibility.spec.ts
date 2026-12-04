import { test } from "@playwright/test";

import { addMember, createGroup, expectNoA11yViolations, openAddExpense } from "./helpers";

test("public pages have no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expectNoA11yViolations(page, "landing");
  await page.goto("/groups/new");
  await expectNoA11yViolations(page, "new group");
});

test("group pages have no accessibility violations", async ({ page }) => {
  const group = await createGroup(page, { name: "A11y trip", creator: "Alice" });
  await addMember(page, group, "Bob");

  const dialog = await openAddExpense(page, group);
  await expectNoA11yViolations(page, "add expense dialog");
  await dialog.getByLabel("Description").fill("Dinner");
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("40");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await dialog.waitFor({ state: "hidden" });

  for (const [path, where] of [
    ["", "expenses"],
    ["/balances", "balances"],
    ["/settlements", "settlements"],
    ["/settings", "settings"],
  ] as const) {
    await page.goto(group + path);
    await expectNoA11yViolations(page, where);
  }
});

test("unlock and identity screens have no accessibility violations", async ({ page, browser }) => {
  const group = await createGroup(page, {
    name: "A11y locked",
    creator: "Alice",
    password: "s3cret",
  });
  const otherDevice = await browser.newContext();
  const other = await otherDevice.newPage();
  await other.goto(group);
  await expectNoA11yViolations(other, "unlock");
  await other.getByRole("textbox", { name: "Password" }).fill("s3cret");
  await other.getByRole("button", { name: "Unlock" }).click();
  await other.getByText("Who are you?").waitFor();
  await expectNoA11yViolations(other, "identity picker");
  await otherDevice.close();
});
