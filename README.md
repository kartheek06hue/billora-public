# Billora

Billora is a browser-based invoice builder for a fictional portfolio demonstration. Edit business and client details, preview the invoice as you work, and download a selectable-text A4 PDF.

- Add up to 200 line items, select INR, USD, EUR, or GBP, and apply a fixed or percentage discount and illustrative tax.
- Add a local PNG, JPEG, or WebP logo, invoice notes, and payment terms. Supported logos are up to 2 MB and 4,096 × 4,096 decoded pixels.
- Start with a fictional sample or reset to a blank invoice. The workspace, guide, and custom 404 support static hosting.

Built with Next.js App Router, React, strict TypeScript, Tailwind CSS, Zod, jsPDF and AutoTable. Browser verification uses Playwright, axe, and Poppler.

## Develop locally

Use Node.js 24.22.3 from [.nvmrc](.nvmrc) and npm. Install Chromium with `npx playwright install chromium`, or set `CHROMIUM_PATH` to a compatible Chromium executable. Install Poppler utilities for PDF checks and rendering.

```sh
nvm use
npm ci
npm run dev
```

## Verify and build

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run serve
```

For the project path, run both the build and browser suite with the same base path.

```sh
export NEXT_PUBLIC_BASE_PATH=/billora-public
npm run build
npm run test:e2e
npm run serve
```

The static export is written to `out/`. Leave `NEXT_PUBLIC_BASE_PATH` unset for root hosting. For project hosting, supply the base path at build time without a trailing slash. The [manual Pages workflow](.github/workflows/pages.yml) verifies both exports before uploading the final static artifact. The planned deployment URL is [kartheek06hue.github.io/billora-public/](https://kartheek06hue.github.io/billora-public/). Release requires approval and Pages setup.

## Calculation rules

- Billora uses exact integer minor units with two decimal places for each supported currency. Quantities are positive with up to three decimals and a maximum of 1,000,000. Rates allow zero, use up to two decimals, and are capped at 1,000,000.00. Enter plain decimals with a period.
- Multiply quantity by rate and round each line half up to the nearest minor unit. Add the rounded lines. Compute the selected discount from the subtotal and round it half up. A fixed discount can equal the subtotal and uses up to two decimals.
- Subtract the discount, then apply illustrative tax to the discounted amount and round the tax half up. Add the tax to the discounted amount. Discount and tax percentages range from 0 to 100 with up to two decimals. A 100% discount yields zero taxable amount and tax. In a tie, 0.005 rounds to 0.01.
- Changing currency updates formatting without converting amounts. The sample totals ₹47,790.00 from a ₹45,000.00 subtotal, ₹4,500.00 discount, and ₹7,290.00 tax on ₹40,500.00.

## PDF and privacy

The browser renders the selectable-text PDF locally using jsPDF, AutoTable, and embedded fonts. Item headings repeat across pages, and page numbers and the demonstration disclaimer appear on each page. PDF text supports printable Basic Latin, Latin-1 Supplement, Latin Extended-A, U+2010–2015, U+2018–201F, U+2022, U+2026, U+20AC, and U+20B9. Use precomposed accents. Unsupported characters, including emoji and other scripts, trigger validation errors.

Invoice entries and logos stay in browser memory. Reload restores the fictional sample. Reset clears the form and logo, and choosing Reset or Load sample asks for confirmation when there are edits. A downloaded PDF stays on your device after reset or reload.

Billora uses a generic illustrative tax calculation. Every export is marked **DEMONSTRATION ONLY — NOT A TAX INVOICE**. Jurisdiction-specific tax or invoicing requirements need separate professional review.

See the [asset credits](ASSET_CREDITS.md), [font licenses](public/fonts/), and [third-party notices](public/third-party-notices.txt).
