import { devices, expect, test } from "@playwright/test";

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

test.describe("on an Android phone", () => {
  test.use({ userAgent: devices["Pixel 5"].userAgent });

  test("the install prompt waits for a second visit even when the page re-renders", async ({
    page,
    context,
  }) => {
    const group = await createGroup(page, { name: "Install trip", creator: "Alice" });
    // Storage cleared but access kept (e.g. Safari purging site data): the next visit counts
    // as the first, and recording the recent group re-renders the route during it.
    await page.evaluate(() => localStorage.clear());
    await context.clearCookies({ name: "split-weiss-recent-groups" });
    const prompt = page.getByText("Install SplitWeiss");

    await page.goto(group);
    await expect
      .poll(async () =>
        (await context.cookies()).some((c) => c.name === "split-weiss-recent-groups")
      )
      .toBe(true);
    await page.waitForLoadState("networkidle");
    await expect(prompt).toBeHidden();

    await page.reload();
    await expect(prompt).toBeVisible();
  });
});
