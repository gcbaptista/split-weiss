import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Creates a group through the UI and returns its URL path (e.g. /groups/abc123). */
export async function createGroup(
  page: Page,
  {
    name,
    creator,
    password,
    currency,
  }: { name: string; creator: string; password?: string; currency?: string }
): Promise<string> {
  await page.goto("/groups/new");
  await page.getByLabel("Your name").fill(creator);
  await page.getByLabel("Group name").fill(name);
  if (currency) {
    await page.getByRole("combobox", { name: "Currency" }).click();
    await page.getByRole("option", { name: new RegExp(`^${currency}\\b`) }).click();
  }
  if (password) await page.getByLabel("Password (optional)").fill(password);
  await page.getByRole("button", { name: "Create group" }).click();
  await page.waitForURL((url) => /^\/groups\/(?!new$)[^/]+$/.test(url.pathname));
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname;
}

export async function addMember(page: Page, groupPath: string, memberName: string) {
  await page.goto(`${groupPath}/settings`);
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(memberName);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(memberName, { exact: true })).toBeVisible();
}

export async function openAddExpense(page: Page, groupPath: string) {
  await page.goto(groupPath);
  await page.getByRole("button", { name: "Add expense" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add expense" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Fails with the list of WCAG 2.1 A/AA violations axe finds on the current page. */
export async function expectNoA11yViolations(page: Page, where: string) {
  // Next streams metadata from async generateMetadata, so <title> can land after the content.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = violations.map(
    (v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`
  );
  expect(summary, `accessibility violations on ${where}`).toEqual([]);
}
