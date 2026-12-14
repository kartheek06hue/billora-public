import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { boundaryNotes, boundaryTerms, maximumInvoice } from "./pdf-edge-fixture";
import { inspectPdfLayout, wordBounds, wordText } from "./pdf-layout";

const disclaimer = "DEMONSTRATION ONLY — NOT A TAX INVOICE";

async function documentDownload(page: Page, info: TestInfo, key: string, suggested = "invoice-INV-001.pdf") {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(suggested);
  const path = info.outputPath(`${key}.pdf`);
  await download.saveAs(path);
  const text = execFileSync("pdftotext", ["-layout", path, "-"], { encoding: "utf8" });
  const meta = execFileSync("pdfinfo", [path], { encoding: "utf8" });
  const pages = text.split("\f").filter((part) => part.trim());
  expect(meta).toMatch(/Page size:\s+595\.28 x 841\.89 pts \(A4\)/);
  expect(meta).toMatch(/Title:\s+Billora demonstration invoice/);
  expect(meta).not.toMatch(/Studio North|Acme Demo|INV-001|@/);
  expect(Number(meta.match(/^Pages:\s+(\d+)/m)?.[1])).toBe(pages.length);
  expect(pages.length).toBeGreaterThan(0);
  for (const [index, part] of pages.entries()) {
    expect(part).toContain(disclaimer);
    expect(part).toContain(`Page ${index + 1} of ${pages.length}`);
    expect(part.replace(disclaimer, "").replace(/Page \d+ of \d+/, "").trim().length).toBeGreaterThan(0);
  }
  await info.attach(`${key}-text`, { body: text, contentType: "text/plain" });
  console.info(`PDF ${key}: ${pages.length} page(s)`);
  return { path, text, pages };
}

function verifySample(text: string, symbol: string, fixed = false) {
  for (const content of ["INV-001", "Studio North Demo", "Acme Demo Company", "Website design", "Development", "Maintenance", "Dec 1, 2026", "Dec 15, 2026"]) {
    expect(text).toContain(content);
  }
  const row = (name: string, value: string) => {
    const match = text.split("\n").find((line) => line.includes(name));
    expect(match, name).toContain(symbol + value);
  };
  row("Subtotal", "45,000.00");
  row(fixed ? "Discount" : "Discount (10%)", fixed ? "5,000.00" : "4,500.00");
  row("Taxable amount", fixed ? "40,000.00" : "40,500.00");
  row("Illustrative tax (18%)", fixed ? "7,200.00" : "7,290.00");
  row("Total due", fixed ? "47,200.00" : "47,790.00");
}

async function testLogo(page: Page, label = "LOGO TEST") {
  const encoded = await page.evaluate((text) => {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 80;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#e9e5ff";
    ctx.fillRect(0, 0, 220, 80);
    ctx.fillStyle = "#4338ca";
    ctx.fillRect(10, 10, 52, 60);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(text, 72, 46);
    return canvas.toDataURL("image/png").split(",")[1];
  }, label);
  return Buffer.from(encoded, "base64");
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.getByTestId("preview-total")).toHaveText("₹47,790.00");
});

test("extracts standard sample, percentage discount and the INR glyph", async ({ page }, info) => {
  const { text, path, pages } = await documentDownload(page, info, "sample-inr");
  verifySample(text, "₹");
  expect(pages).toHaveLength(1);
  const fonts = execFileSync("pdffonts", [path], { encoding: "utf8" });
  expect(fonts.match(/BilloraSans\s+CID TrueType\s+Identity-H\s+yes\s+no\s+yes/g)?.length).toBe(2);
});

test("extracts a fixed-discount PDF with expected taxable base and tax", async ({ page }, info) => {
  await page.getByLabel("Discount type").selectOption("fixed");
  await page.getByLabel("Discount amount").fill("5000");
  const { text, pages } = await documentDownload(page, info, "fixed-discount");
  verifySample(text, "₹", true);
  expect(pages).toHaveLength(1);
});

for (const [currency, symbol] of [["USD", "$"], ["EUR", "€"], ["GBP", "£"]]) {
  test(`extracts the correct ${currency} glyph and unconverted amounts`, async ({ page }, info) => {
    await page.getByLabel("Currency", { exact: true }).selectOption(currency);
    const { text, pages } = await documentDownload(page, info, currency.toLowerCase());
    verifySample(text, symbol);
    expect(text).toContain(`Total due (${currency})`);
    expect(pages).toHaveLength(1);
  });
}

test("embeds the normalized logo and wraps long parties, descriptions and terms", async ({ page }, info) => {
  const picker = page.getByLabel("Upload business logo");
  await picker.setInputFiles({ name: "demo-logo.png", mimeType: "image/png", buffer: await testLogo(page) });
  await expect(page.getByRole("img", { name: "Business logo" })).toBeVisible();
  const businessAddress = "Floor seven, Suite of Fictional Design, 24 North Avenue and Demonstration Square. ".repeat(3) + "Business address end.";
  const clientAddress = "Attention accounts, Wing B, 18 Market Lane, Fictional Technology and Design District. ".repeat(3) + "Client address end.";
  await page.getByLabel("Address").nth(0).fill(businessAddress);
  await page.getByLabel("Address").nth(1).fill(clientAddress);
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Description").fill("Website design ".concat("Design, planning and accessible components. ".repeat(10), "Description end."));
  await page.getByLabel("Invoice notes").fill("Note café — £ € ₹.\n".repeat(85) + "Notes end.");
  await page.getByLabel("Payment terms").fill("Fictional reference terms.\n".repeat(69) + "Terms end.");
  const { text, path, pages } = await documentDownload(page, info, "logo-and-text");
  verifySample(text, "₹");
  const column = (x: number) => execFileSync("pdftotext", [
    "-f", "1", "-l", "1", "-x", String(x), "-y", "0", "-W", "255", "-H", "842", path, "-",
  ], { encoding: "utf8" }).replace(/\s+/g, " ");
  expect(column(42)).toContain("Business address end.");
  expect(column(305)).toContain("Client address end.");
  for (const label of ["Description end.", "Note café — £ € ₹.", "Notes end.", "Terms end."]) expect(text).toContain(label);
  expect(pages.length).toBeGreaterThan(2);
  const images = execFileSync("pdfimages", ["-list", path], { encoding: "utf8" });
  expect(images).toMatch(/1\s+0\s+image\s+220\s+80/);
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(page.getByRole("img", { name: "Business logo" })).toHaveCount(0);
});

function withoutWhitespace(value: string) {
  return value.replace(/\s/g, "");
}

function bodyText(pages: string[]) {
  return pages.map((part) => part.replace(disclaimer, "").replace(/Page \d+ of \d+/, "")).join("");
}

test("keeps maximum-width header and party fields inside the PDF margins", async ({ page }, info) => {
  const fixture = maximumInvoice;
  await page.getByLabel("Invoice number").fill(fixture.number);
  await page.getByLabel("Issue date", { exact: true }).fill("2099-09-30");
  await page.getByLabel("Due date", { exact: true }).fill("2099-11-30");
  for (const [index, party] of [fixture.business, fixture.client].entries()) {
    await page.getByLabel(index === 0 ? "Business name" : "Client name").fill(party.name);
    await page.getByLabel("Address").nth(index).fill(party.address);
    await page.getByLabel("Email").nth(index).fill(party.email);
    await page.getByLabel("Tax ID").nth(index).fill(party.tax);
  }
  for (const [index, description] of fixture.descriptions.entries()) {
    await page.getByRole("group", { name: `Item ${index + 1}`, exact: true }).getByLabel("Description").fill(description);
  }
  await page.getByLabel("Invoice notes").fill(fixture.notes);
  await page.getByLabel("Payment terms").fill(fixture.terms);
  await page.getByLabel("Upload business logo").setInputFiles({
    name: "fictional-edge-logo.png", mimeType: "image/png", buffer: await testLogo(page, "EDGE DEMO"),
  });
  await expect(page.getByRole("img", { name: "Business logo" })).toBeVisible();

  expect(fixture.number).toHaveLength(42);
  for (const party of [fixture.business, fixture.client]) {
    expect(party.name).toHaveLength(100);
    expect(party.address).toHaveLength(360);
    expect(party.tax).toHaveLength(64);
  }
  expect(fixture.notes).toHaveLength(2000);
  expect(fixture.terms).toHaveLength(2000);

  const { path, pages, text } = await documentDownload(page, info, "maximum-fields", `invoice-${fixture.number}.pdf`);
  expect(pages).toHaveLength(5);
  const layout = inspectPdfLayout(path, pages.length);
  const [first] = layout.pages;
  const heading = first.find((word) => word.text === "INVOICE" && word.top < 200)!;
  const partyLabel = first.find((word) => word.text === "FROM")!;
  const number = first.filter((word) => word.left < 350 && word.top >= heading.bottom && word.top < partyLabel.top);
  const dates = first.filter((word) => word.left >= 350 && word.top < partyLabel.top);
  const numberBounds = wordBounds(number);
  const dateBounds = wordBounds(dates);
  expect(withoutWhitespace(wordText(number))).toBe(`#${fixture.number}`);
  expect(new Set(number.map((word) => word.top)).size).toBe(2);
  expect(wordText(dates)).toBe("Issue date Sep 30, 2099 Due date Nov 30, 2099");
  expect(heading.bottom).toBeLessThan(numberBounds.top);
  expect(Math.max(heading.right, numberBounds.right)).toBeLessThan(dateBounds.left);
  expect(Math.max(dateBounds.bottom, numberBounds.bottom)).toBeLessThan(partyLabel.top);

  const tableTop = first.find((word) => word.text === "Description")?.top ?? 796;
  const partyWords = first.filter((word) => word.top >= partyLabel.top && word.top < tableTop);
  const business = partyWords.filter((word) => word.left < 300);
  const client = partyWords.filter((word) => word.left >= 300);
  const expectedParty = (label: string, party: typeof fixture.business) =>
    withoutWhitespace(`${label} ${party.name} ${party.address} ${party.email} Tax ID ${party.tax}`);
  expect(withoutWhitespace(wordText(business))).toBe(expectedParty("FROM", fixture.business));
  expect(withoutWhitespace(wordText(client))).toBe(expectedParty("BILL TO", fixture.client));
  const leftParty = wordBounds(business);
  const rightParty = wordBounds(client);
  expect(leftParty.right).toBeLessThan(rightParty.left - 25);
  const descriptionColumn = layout.pages.flatMap((words, index) => {
    const tableHeader = words.find((word) => word.text === "Description");
    if (!tableHeader) return [];
    const tableEnd = words.find((word) => word.text === "Subtotal")?.top ?? 796;
    const column = words.filter((word) => word.left < 258 && word.top > tableHeader.top && word.top < tableEnd);
    expect(column.length, `page ${index + 1} must not have an item heading without a row`).toBeGreaterThan(0);
    return [wordText(column)];
  }).join(" ");
  expect(withoutWhitespace(descriptionColumn)).toBe(withoutWhitespace(fixture.descriptions.join("")));
  const body = withoutWhitespace(bodyText(pages));
  expect(body).toContain(withoutWhitespace(fixture.notes));
  expect(body).toContain(withoutWhitespace(fixture.terms));
  expect(text).toMatch(/Total due \(INR\)\s+₹47,790\.00/);
  expect(execFileSync("pdfimages", ["-list", path], { encoding: "utf8" })).toMatch(/1\s+0\s+image\s+220\s+80/);
  const geometry = { pageCount: pages.length, title: heading, invoiceNumber: numberBounds, dates: dateBounds, leftParty, rightParty, pages: layout.summary };
  await info.attach("maximum-fields-boxes", { body: layout.tsv, contentType: "text/tab-separated-values" });
  await info.attach("maximum-fields-geometry", { body: JSON.stringify(geometry, null, 2), contentType: "application/json" });
  console.info("Maximum-field PDF layout:", JSON.stringify(geometry));
});

for (const [noteCount, termsPage] of [[16, 1], [17, 2]]) {
  test(`keeps payment terms together at the page boundary after ${noteCount} note lines`, async ({ page }, info) => {
    const notes = boundaryNotes(noteCount);
    await page.getByLabel("Invoice notes").fill(notes);
    await page.getByLabel("Payment terms").fill(boundaryTerms);
    const { path, pages } = await documentDownload(page, info, `terms-boundary-${noteCount}`);
    expect(pages).toHaveLength(termsPage + 1);
    const layout = inspectPdfLayout(path, pages.length);
    const headingPage = pages.findIndex((part) => part.includes("Payment terms")) + 1;
    const firstTermPage = pages.findIndex((part) => part.includes("BoundaryTerm-01")) + 1;
    const finalTermPage = pages.findIndex((part) => part.includes("BoundaryTerm-54")) + 1;
    expect(headingPage).toBe(termsPage);
    expect(firstTermPage).toBe(headingPage);
    expect(finalTermPage).toBeGreaterThan(headingPage);
    const body = withoutWhitespace(bodyText(pages));
    expect(body).toContain(withoutWhitespace(notes));
    expect(body).toContain(withoutWhitespace(boundaryTerms));
    const heading = layout.pages[headingPage - 1].find((word) => word.text === "Payment")!;
    const firstTerm = layout.pages[headingPage - 1].find((word) => word.text === "BoundaryTerm-01")!;
    expect(heading.bottom).toBeLessThan(firstTerm.top);
    const geometry = {
      pageCount: pages.length, noteCount, headingPage, headingTop: heading.top,
      firstTermTop: firstTerm.top, finalTermPage, pages: layout.summary,
    };
    await info.attach("terms-boundary-boxes", { body: layout.tsv, contentType: "text/tab-separated-values" });
    await info.attach("terms-boundary-geometry", { body: JSON.stringify(geometry, null, 2), contentType: "application/json" });
    console.info("Terms boundary PDF layout:", JSON.stringify(geometry));
  });
}

test("rejects unsupported and malformed logos and over-dimension images", async ({ page }) => {
  const picker = page.getByLabel("Upload business logo");
  await picker.setInputFiles({ name: "demo.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg />") });
  await expect(page.getByRole("alert").filter({ hasText: "Choose a PNG, JPEG or WebP image." })).toBeVisible();
  await picker.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) });
  await expect(page.getByRole("alert").filter({ hasText: "This image could not be decoded. Try another file." })).toBeVisible();
  const wide = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4097;
    canvas.height = 1;
    return canvas.toDataURL().split(",")[1];
  });
  await picker.setInputFiles({ name: "large.png", mimeType: "image/png", buffer: Buffer.from(wide, "base64") });
  await expect(page.getByRole("alert").filter({ hasText: "Image width and height must each be 4,096 pixels or less." })).toBeVisible();
  await picker.setInputFiles({ name: "oversize.png", mimeType: "image/png", buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  await expect(page.getByRole("alert").filter({ hasText: "Choose an image of up to 2 MB." })).toBeVisible();
  await expect(page.getByRole("img", { name: "Business logo" })).toHaveCount(0);
});

test("exports 100 rows with repeated headings and consistent totals", async ({ page }, info) => {
  test.setTimeout(150_000);
  for (let index = 1; index <= 100; index++) {
    if (index > 3) await page.getByRole("button", { name: "Add item" }).click();
    const row = page.getByRole("group", { name: `Item ${index}`, exact: true });
    await row.getByLabel("Description").fill(`Demo line ${String(index).padStart(3, "0")} — fictional service with a description long enough to wrap in the item table.`);
    await row.getByLabel("Unit rate").fill("10.00");
  }
  await expect(page.getByTestId("preview-total")).toHaveText("₹1,062.00");
  const { text, pages } = await documentDownload(page, info, "hundred-items");
  expect(pages.length).toBeGreaterThanOrEqual(4);
  for (const index of Array.from({ length: 100 }, (_, index) => index + 1)) {
    expect(text).toContain(`Demo line ${String(index).padStart(3, "0")}`);
  }
  const rowPages = pages.filter((part) => part.includes("Demo line"));
  for (const part of rowPages) expect(part).toMatch(/Description\s+Qty\s+Unit rate\s+Amount/);
  for (const [label, expected] of [["Subtotal", "₹1,000.00"], ["Discount (10%)", "₹100.00"], ["Taxable amount", "₹900.00"], ["Illustrative tax (18%)", "₹162.00"], ["Total due", "₹1,062.00"]]) {
    expect(text.split("\n").find((line) => line.includes(label))).toContain(expected);
  }
});

test("exports a zero total and a safe filename", async ({ page }, info) => {
  await page.getByLabel("Invoice number").fill("../DEMO café");
  await page.getByLabel("Discount (%)", { exact: true }).fill("100");
  const { text, pages } = await documentDownload(page, info, "zero-total", "invoice-DEMO-cafe.pdf");
  expect(text).toContain("../DEMO café");
  for (const label of ["Taxable amount", "Illustrative tax", "Total due"]) {
    expect(text.split("\n").find((line) => line.includes(label))).toContain("₹0.00");
  }
  expect(pages).toHaveLength(1);
});

test("keeps invoice data out of requests, URLs, logs and browser stores", async ({ page, context }, info) => {
  const marker = "BILLORA_SENTINEL_512";
  const requests: { url: string; method: string; body: string; headers: Record<string, string> }[] = [];
  const logs: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), body: request.postData() ?? "", headers: request.headers() }));
  page.on("console", (message) => logs.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  const storage = () => page.evaluate(async () => ({
    local: Object.keys(localStorage), session: Object.keys(sessionStorage),
    databases: await indexedDB.databases(), caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }));
  const empty = { local: [], session: [], databases: [], caches: [], workers: 0 };
  await page.reload();
  expect(await storage()).toEqual(empty);
  expect(await context.cookies()).toEqual([]);
  const url = page.url();
  await page.getByLabel("Business name").fill(marker);
  await page.getByLabel("Client name").fill(`${marker} client`);
  await page.getByLabel("Tax ID").first().fill(`${marker} tax`);
  await page.getByLabel("Invoice notes").fill(`${marker} notes`);
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Description").fill(`${marker} line`);
  await page.getByLabel("Upload business logo").setInputFiles({ name: `${marker}.png`, mimeType: "image/png", buffer: await testLogo(page, marker) });
  await expect(page.getByRole("img", { name: "Business logo" })).toBeVisible();
  expect(await storage()).toEqual(empty);
  const { path, text } = await documentDownload(page, info, "privacy");
  expect(text).toContain(marker);
  expect((await readFile(path)).length).toBeGreaterThan(1000);
  expect(await storage()).toEqual(empty);
  expect(await context.cookies()).toEqual([]);
  expect(JSON.stringify({ requests, logs, errors })).not.toContain(marker);
  expect(errors).toEqual([]);
  expect(page.url()).toBe(url);
  expect(requests.filter(({ url: requested }) => requested.startsWith("http")).every(({ url: requested, method, body }) =>
    new URL(requested).origin === new URL(url).origin && ["GET", "HEAD"].includes(method) && !body
  )).toBe(true);
  const observed = { requests: requests.filter(({ url: requested }) => /^https?:/.test(requested)).map(({ url: requested, method }) => ({ path: new URL(requested).pathname, method })), pageErrors: errors.length, storage: empty };
  await info.attach("network-and-storage", { body: JSON.stringify(observed, null, 2), contentType: "application/json" });
  console.info("Privacy:", JSON.stringify(observed));
  await page.reload();
  await expect(page.getByLabel("Business name")).toHaveValue("Studio North Demo");
  await expect(page.getByRole("img", { name: "Business logo" })).toHaveCount(0);
});

test("shows an accessible PDF generation error and allows retry", async ({ page }, info) => {
  await page.route("**/fonts/billora-regular.ttf", (route) => route.abort());
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The PDF could not be generated. Try Download PDF again." })).toBeVisible();
  await page.unroute("**/fonts/billora-regular.ttf");
  const { text } = await documentDownload(page, info, "retry");
  expect(text).toContain("₹47,790.00");
});
