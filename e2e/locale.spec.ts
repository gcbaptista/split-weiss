import { expect, test } from "@playwright/test";

test("switching the language re-renders the page in it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Português" }).click();

  await expect(page.getByRole("combobox", { name: "Idioma" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
});
