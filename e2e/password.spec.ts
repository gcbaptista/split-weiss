import { expect, test } from "@playwright/test";

import { createGroup } from "./helpers";

test("a password-protected group asks other devices for the password", async ({
  page,
  browser,
}) => {
  const group = await createGroup(page, {
    name: "Locked trip",
    creator: "Alice",
    password: "s3cret",
  });

  // A fresh browser context is a new device: no cookies, no access.
  const otherDevice = await browser.newContext();
  const other = await otherDevice.newPage();
  await other.goto(group);
  await expect(other.getByText("Enter password")).toBeVisible();
  await expect(other.getByRole("heading", { level: 1, name: "Locked trip" })).toHaveCount(0);

  await other.getByRole("textbox", { name: "Password" }).fill("wrong");
  await other.getByRole("button", { name: "Unlock" }).click();
  await expect(other.getByText("Wrong password")).toBeVisible();

  await other.getByRole("textbox", { name: "Password" }).fill("s3cret");
  await other.getByRole("button", { name: "Unlock" }).click();
  await expect(other.getByText("Who are you?")).toBeVisible();
  await otherDevice.close();
});
