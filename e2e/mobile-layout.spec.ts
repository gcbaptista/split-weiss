import { expect, test } from "@playwright/test";

import { addMember, createGroup, openAddExpense } from "./helpers";

// A short screen puts the settle-up card where the FAB sits, as on a phone with the install banner.
test.use({ viewport: { width: 390, height: 400 }, isMobile: true, hasTouch: true });

test("the add-expense button doesn't cover the last item once scrolled to the end", async ({
  page,
}) => {
  const group = await createGroup(page, { name: "FAB trip", creator: "Alice" });
  await addMember(page, group, "Bob");

  const dialog = await openAddExpense(page, group);
  await dialog.getByLabel("Description").fill("Dinner");
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("40");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog).toBeHidden();

  await page.goto(`${group}/settlements`);
  const settleUp = page.getByRole("button", { name: "Settle up" });
  const fab = page.getByRole("button", { name: "Add expense" });
  await expect(settleUp).toBeVisible();
  await expect(fab).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const [button, plus] = await Promise.all([settleUp.boundingBox(), fab.boundingBox()]);
  expect(button && plus).toBeTruthy();
  // The FAB is fixed; the button must end above its top edge.
  expect(button!.y + button!.height).toBeLessThanOrEqual(plus!.y);
});

test.describe("on a tablet-width screen", () => {
  test.use({ viewport: { width: 700, height: 900 }, isMobile: false, hasTouch: false });

  test("shows a single add-expense button", async ({ page }) => {
    const group = await createGroup(page, { name: "Tablet trip", creator: "Alice" });
    await page.goto(group);
    await expect(
      page.getByRole("button", { name: "Add expense" }).filter({ visible: true })
    ).toHaveCount(1);
  });
});
