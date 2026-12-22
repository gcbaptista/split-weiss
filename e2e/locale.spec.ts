import { expect, test } from "@playwright/test";

import { createGroup } from "./helpers";

test("switching the language re-renders the page in it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Português" }).click();

  await expect(page.getByRole("combobox", { name: "Idioma" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
});

test("errors from the server and from form validation are in the chosen language", async ({
  page,
  browser,
  baseURL,
}) => {
  const group = await createGroup(page, { name: "Trip", creator: "Alice", password: "s3cret" });

  const otherDevice = await browser.newContext();
  await otherDevice.addCookies([{ name: "locale", value: "pt", url: baseURL! }]);
  const other = await otherDevice.newPage();
  await other.goto(group);

  await other.getByRole("button", { name: "Desbloquear" }).click();
  await expect(other.getByText("A palavra-passe é obrigatória")).toBeVisible();

  await other.getByRole("textbox", { name: "Palavra-passe" }).fill("wrong");
  await other.getByRole("button", { name: "Desbloquear" }).click();
  await expect(other.getByText("Palavra-passe errada")).toBeVisible();
  await otherDevice.close();
});
