import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3000/";
const folder = process.argv[3] ?? "docs/evidence";
mkdirSync(folder, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1040 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const capture = async (name, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${folder}/${name}.png`, animations: "disabled", fullPage });
  };
  const go = async () => {
    await page.goto(origin, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Invoice generator", exact: true }).waitFor();
  };

  await go();
  await capture("01-desktop-workspace");
  await page.getByRole("heading", { name: "Line items" }).evaluate((node) => node.scrollIntoView({ block: "start" }));
  await capture("04-line-items");
  await page.getByRole("heading", { name: "Discount & tax" }).evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.getByLabel("Discount type").selectOption("fixed");
  await page.getByLabel("Discount amount").fill("5000");
  await capture("05-discount-and-tax");
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Qty").fill("1e4");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await capture("06-validation");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.getByRole("alertdialog").waitFor();
  await capture("08-reset-dialog");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Guide" }).click();
  await page.getByRole("heading", { name: "Invoice guide", exact: true }).waitFor();
  await capture("07-guide");

  await page.setViewportSize({ width: 375, height: 900 });
  await go();
  await capture("02-mobile-editor");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await capture("03-mobile-preview", true);
} finally {
  await browser.close();
}
