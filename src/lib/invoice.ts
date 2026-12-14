import { z } from "zod";
import { calculateInvoice, currencies, MAX_ITEMS } from "./money.ts";
import type { Totals } from "./money.ts";

export const LIMITS = { name: 100, address: 360, email: 160, taxId: 64, number: 42, description: 500, notes: 2000 } as const;
export const DISCLAIMER = "DEMONSTRATION ONLY — NOT A TAX INVOICE";

// Matches the supported writing range of the embedded Noto Sans subset.
const singleLine = /^[\u0020-\u007E\u00A0-\u017F\u2010-\u2015\u2018-\u201F\u2022\u2026\u20AC\u20B9]*$/u;
const multiline = /^[\n\u0020-\u007E\u00A0-\u017F\u2010-\u2015\u2018-\u201F\u2022\u2026\u20AC\u20B9]*$/u;
const unsupportedText = "Use supported Latin letters, numbers or punctuation. See the guide for details.";

function invoiceText(max: number, required?: string, allowNewlines = false) {
  return z.string().trim().max(max, `Use at most ${max} characters.`)
    .refine((value) => !required || value.length > 0, required)
    .refine((value) => (allowNewlines ? multiline : singleLine).test(value), unsupportedText);
}

const email = z.email();
const party = z.object({
  name: invoiceText(LIMITS.name, "Enter a name."),
  address: invoiceText(LIMITS.address, undefined, true),
  email: invoiceText(LIMITS.email).refine((value) => !value || email.safeParse(value).success, "Enter a valid email address."),
  taxId: invoiceText(LIMITS.taxId),
});

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && day >= 1 && day <= (days[month - 1] ?? 0);
}

const date = z.string().refine(isCalendarDate, "Enter a valid calendar date.");
const schema = z.object({
  number: invoiceText(LIMITS.number, "Enter an invoice number."),
  issue: date,
  due: date,
  currency: z.enum(currencies),
  business: party,
  client: party,
  items: z.array(z.object({
    id: z.string(),
    description: invoiceText(LIMITS.description, "Enter a description.", true),
    quantity: z.string().trim(),
    rate: z.string().trim(),
  })).min(1, "Add at least one line item.").max(MAX_ITEMS),
  discountMode: z.enum(["none", "percentage", "fixed"]),
  discount: z.string().trim(),
  tax: z.string().trim(),
  notes: invoiceText(LIMITS.notes, undefined, true),
  terms: invoiceText(LIMITS.notes, undefined, true),
  logo: z.object({ dataUrl: z.string(), width: z.number(), height: z.number() }).nullable(),
}).superRefine(({ issue, due }, ctx) => {
  if (isCalendarDate(issue) && isCalendarDate(due) && due < issue) {
    ctx.addIssue({ code: "custom", path: ["due"], message: "Due date must be on or after the issue date." });
  }
});

export type Invoice = z.input<typeof schema>;
export type Party = Invoice["business"];
export type Logo = NonNullable<Invoice["logo"]>;
export type ValidInvoice = { invoice: z.output<typeof schema>; lines: bigint[]; rates: bigint[]; totals: Totals };

export function validateInvoice(invoice: Invoice) {
  const parsed = schema.safeParse(invoice);
  const calculation = calculateInvoice(invoice);
  const errors = { ...calculation.errors };
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      errors[path] ??= issue.message;
    }
  }
  const valid: ValidInvoice | null = parsed.success && calculation.totals
    ? { invoice: parsed.data, lines: calculation.lines.map((line) => line ?? 0n), rates: calculation.rates.map((rate) => rate ?? 0n), totals: calculation.totals }
    : null;
  return { ...calculation, errors, valid };
}

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(value: string) {
  if (!isCalendarDate(value)) return "—";
  const [year, month, day] = value.split("-");
  return `${months[Number(month) - 1]} ${Number(day)}, ${year}`;
}

export function totalRows(invoice: Pick<Invoice, "discountMode" | "discount" | "tax">, totals: Totals) {
  const percent = (value: string) => `${Number(value)}%`;
  return [
    { label: "Subtotal", amount: totals.subtotal },
    { label: invoice.discountMode === "percentage" ? `Discount (${percent(invoice.discount)})` : "Discount", amount: totals.discount, deduction: true },
    { label: "Taxable amount", amount: totals.taxable },
    { label: `Illustrative tax (${percent(invoice.tax)})`, amount: totals.tax },
  ];
}

export function emptyItem(id: string): Invoice["items"][number] {
  return { id, description: "", quantity: "1", rate: "" };
}

export function blankInvoice(): Invoice {
  const blankParty = { name: "", address: "", email: "", taxId: "" };
  return {
    number: "", issue: "", due: "", currency: "INR",
    business: { ...blankParty }, client: { ...blankParty },
    items: [emptyItem("blank")], discountMode: "none", discount: "", tax: "0",
    notes: "", terms: "", logo: null,
  };
}

export function sampleInvoice(): Invoice {
  return {
    number: "INV-001", issue: "2026-12-01", due: "2026-12-15", currency: "INR",
    business: { name: "Studio North Demo", address: "24 North Avenue\nMumbai, India", email: "hello@studionorth.example", taxId: "" },
    client: { name: "Acme Demo Company", address: "18 Market Lane\nBengaluru, India", email: "accounts@acme.example", taxId: "" },
    items: [
      { id: "design", description: "Website design", quantity: "1", rate: "15000.00" },
      { id: "development", description: "Development", quantity: "1", rate: "25000.00" },
      { id: "maintenance", description: "Maintenance", quantity: "1", rate: "5000.00" },
    ],
    discountMode: "percentage", discount: "10", tax: "18",
    notes: "Thank you for your business.", terms: "Payment is due within 14 days of the issue date.", logo: null,
  };
}
