import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const total = (page: Page) => page.getByTestId("preview-total");
const item = (page: Page, index: number) => page.getByRole("group", { name: `Item ${index}`, exact: true });
const axeTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1, name: "Invoice generator" })).toBeVisible();
});

test("loads the sample, exports noindex metadata and navigates with direct refresh", async ({ page }) => {
  await expect(total(page)).toHaveText("₹47,790.00");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await page.getByRole("link", { name: "Guide" }).click();
  await expect(page.getByRole("heading", { name: "Invoice guide", exact: true })).toBeVisible();
  const response = await page.reload();
  expect(response?.status()).toBe(200);
  await page.getByRole("link", { name: "Back to workspace" }).click();
  await expect(total(page)).toHaveText("₹47,790.00");
});

test("edits parties and line items with exact fractional rounding", async ({ page }) => {
  await page.getByLabel("Business name").fill("Fractional Studio Demo");
  await page.getByLabel("Client name").fill("Prototype Client Demo");
  await page.getByRole("button", { name: "Add item" }).click();
  const fourth = item(page, 4);
  await expect(fourth.getByLabel("Description")).toBeFocused();
  await fourth.getByLabel("Description").fill("Fractional test");
  await fourth.getByLabel("Qty").fill("0.5");
  await fourth.getByLabel("Unit rate").fill("0.01");
  await expect(fourth.getByText("₹0.01")).toBeVisible();
  const preview = page.getByRole("article", { name: "Invoice document" });
  await expect(preview.getByText("Fractional Studio Demo")).toBeVisible();
  await expect(preview.getByText("Prototype Client Demo")).toBeVisible();
  await expect(total(page)).toHaveText("₹47,790.01");
  await fourth.getByRole("button", { name: "Remove item 4" }).click();
  await expect(total(page)).toHaveText("₹47,790.00");
});

test("changes currency without conversion and applies fixed and percentage discounts", async ({ page }) => {
  await page.getByLabel("Currency", { exact: true }).selectOption("USD");
  await expect(total(page)).toHaveText("$47,790.00");
  await page.getByLabel("Discount type").selectOption("fixed");
  await page.getByLabel("Discount amount").fill("5000");
  await expect(total(page)).toHaveText("$47,200.00");
  await page.getByLabel("Illustrative tax (%)").fill("0");
  await expect(total(page)).toHaveText("$40,000.00");
  await page.getByLabel("Discount type").selectOption("percentage");
  await page.getByLabel("Discount (%)", { exact: true }).fill("100");
  await page.getByLabel("Illustrative tax (%)").fill("100");
  await expect(total(page)).toHaveText("$0.00");
});

test("invalid numeric fields remove totals and block download", async ({ page }) => {
  let downloads = 0;
  page.on("download", () => { downloads++; });
  await item(page, 1).getByLabel("Qty").fill("1e4");
  await expect(page.getByText("Enter a plain decimal number.", { exact: true })).toBeVisible();
  await expect(total(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(item(page, 1).getByLabel("Qty")).toBeFocused();
  await item(page, 1).getByLabel("Qty").fill("1");
  await item(page, 1).getByLabel("Unit rate").fill("0.001");
  await expect(page.getByText("Use up to 2 decimal places.")).toBeVisible();
  expect(downloads).toBe(0);
});

test("rejects missing dates, reversed dates and unsupported text", async ({ page }) => {
  await page.getByLabel("Issue date", { exact: true }).fill("");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(page.getByLabel("Issue date", { exact: true })).toBeFocused();
  await expect(page.getByText("Enter a valid calendar date.")).toBeVisible();
  await page.getByLabel("Issue date", { exact: true }).fill("2026-12-01");
  await page.getByLabel("Due date", { exact: true }).fill("2026-11-30");
  await expect(page.getByText("Due date must be on or after the issue date.")).toBeVisible();
  await page.getByLabel("Invoice notes").fill("Unsupported 💡");
  await expect(page.getByText("Use supported Latin letters", { exact: false })).toBeVisible();
  await expect(page.getByText("Draft · fields to review")).toBeVisible();
});

test("confirms reset, supports Cancel and Escape, restores focus, and reloads the sample", async ({ page }) => {
  await page.getByLabel("Invoice number").fill("INV-EDITED");
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const dialog = page.getByRole("alertdialog");
  await reset.click();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Reset invoice" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(reset).toBeFocused();
  await reset.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Invoice number")).toHaveValue("INV-EDITED");
  await reset.click();
  await dialog.getByRole("button", { name: "Reset invoice" }).click();
  await expect(page.getByLabel("Invoice number")).toHaveValue("");
  await expect(total(page)).toHaveCount(0);
  await expect(reset).toBeFocused();
  await page.reload();
  await expect(page.getByLabel("Invoice number")).toHaveValue("INV-001");
});

test("confirms replacement with the sample", async ({ page }) => {
  await page.getByLabel("Client name").fill("Edited client");
  const sample = page.getByRole("button", { name: "Load sample", exact: true });
  await sample.click();
  const dialog = page.getByRole("alertdialog", { name: "Replace with sample invoice?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Load sample" }).click();
  await expect(page.getByLabel("Client name")).toHaveValue("Acme Demo Company");
  await expect(sample).toBeFocused();
});

test("handles an exported missing route with the custom 404", async ({ page }) => {
  const response = await page.goto("./missing-billora-route/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to workspace" }).click();
  await expect(total(page)).toHaveText("₹47,790.00");
});

test("keyboard skip link reaches workspace content", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Load sample" })).toBeFocused();
});

for (const width of [320, 375, 768, 1024, 1440]) {
  test(`reflows editor and preview at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await expect.poll(fits).toBe(true);
    await expect(page.getByLabel("Invoice number")).toBeInViewport();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeInViewport();
    if (width <= 900) {
      await page.getByRole("button", { name: "Preview", exact: true }).click();
      await expect(page.getByRole("button", { name: "Preview", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByLabel("Invoice number")).toBeHidden();
    }
    await expect(total(page)).toBeVisible();
    await expect.poll(fits).toBe(true);
    const rects = await total(page).evaluate((element) => {
      const cell = element.getBoundingClientRect();
      const table = element.closest("article")!.getBoundingClientRect();
      return { left: cell.left, right: cell.right, paperLeft: table.left, paperRight: table.right };
    });
    expect(rects.left).toBeGreaterThan(rects.paperLeft);
    expect(rects.right).toBeLessThan(rects.paperRight);
  });
}

test("passes selected axe rules for workspace, invalid state, reset, mobile preview and guide", async ({ page }, info) => {
  const reports: { state: string; rules: number; incomplete: string[] }[] = [];
  async function check(state: string) {
    const scan = await new AxeBuilder({ page }).withTags(axeTags).analyze();
    expect(scan.violations, state).toEqual([]);
    reports.push({ state, rules: scan.passes.length, incomplete: scan.incomplete.map(({ id }) => id) });
  }

  await check("workspace");
  await item(page, 1).getByLabel("Qty").fill("-1");
  await check("invalid field");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await check("reset dialog");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 850 });
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await check("mobile preview");
  await page.getByRole("link", { name: "Guide" }).click();
  await check("guide");
  await info.attach("axe-rule-coverage", { body: JSON.stringify(reports, null, 2), contentType: "application/json" });
  console.info("axe:", JSON.stringify(reports));
});
