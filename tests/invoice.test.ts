import { strict as assert } from "node:assert";
import { test } from "node:test";
import { blankInvoice, formatDate, isCalendarDate, sampleInvoice, validateInvoice } from "../src/lib/invoice.ts";
import { calculateInvoice, formatMoney, MAX_ITEMS } from "../src/lib/money.ts";
import type { CalculationInput, LineInput } from "../src/lib/money.ts";

const line = (quantity: string, rate: string): LineInput => ({ quantity, rate });
const base: CalculationInput = { items: [line("1", "45000")], discountMode: "none", discount: "", tax: "0" };
const calculate = (update: Partial<CalculationInput> = {}) => calculateInvoice({ ...base, ...update });

const cases: {
  name: string;
  input?: Partial<CalculationInput>;
  expected: [bigint, bigint, bigint, bigint, bigint];
  lines?: bigint[];
}[] = [
  { name: "A: subtotal only", expected: [4500000n, 0n, 4500000n, 0n, 4500000n] },
  { name: "B: percentage discount", input: { discountMode: "percentage", discount: "10" }, expected: [4500000n, 450000n, 4050000n, 0n, 4050000n] },
  { name: "C: illustrative tax", input: { tax: "18" }, expected: [4500000n, 0n, 4500000n, 810000n, 5310000n] },
  { name: "D: percentage discount before tax", input: { discountMode: "percentage", discount: "10", tax: "18" }, expected: [4500000n, 450000n, 4050000n, 729000n, 4779000n] },
  { name: "E: fixed discount before tax", input: { discountMode: "fixed", discount: "5000", tax: "18" }, expected: [4500000n, 500000n, 4000000n, 720000n, 4720000n] },
  { name: "F: full discount yields zero tax", input: { discountMode: "percentage", discount: "100", tax: "99.99" }, expected: [4500000n, 4500000n, 0n, 0n, 0n] },
  { name: "G: exact decimal multiplication", input: { items: [line("3", "0.10")] }, lines: [30n], expected: [30n, 0n, 30n, 0n, 30n] },
  { name: "H: half-cent line rounds up", input: { items: [line("0.5", "0.01")] }, lines: [1n], expected: [1n, 0n, 1n, 0n, 1n] },
  { name: "I: round each line before summing", input: { items: [line("0.5", "0.01"), line("0.5", "0.01")] }, lines: [1n, 1n], expected: [2n, 0n, 2n, 0n, 2n] },
  { name: "J: half-cent discount rounds up", input: { items: [line("1", "0.05")], discountMode: "percentage", discount: "10" }, expected: [5n, 1n, 4n, 0n, 4n] },
  { name: "K: half-cent tax rounds up", input: { items: [line("1", "0.05")], tax: "10" }, expected: [5n, 0n, 5n, 1n, 6n] },
  { name: "zero-priced item", input: { items: [line("1", "0")] }, expected: [0n, 0n, 0n, 0n, 0n] },
  { name: "fractional quantity and basis-point tax", input: { items: [line("1.234", "100.00")], tax: "12.34" }, expected: [12340n, 0n, 12340n, 1523n, 13863n] },
  { name: "fixed discount equal to subtotal", input: { discountMode: "fixed", discount: "45000.00", tax: "100" }, expected: [4500000n, 4500000n, 0n, 0n, 0n] },
  { name: "all 200 maximum lines with maximum tax", input: { items: Array.from({ length: 200 }, () => line("1000000.000", "1000000.00")), tax: "100" }, expected: [20000000000000000n, 0n, 20000000000000000n, 20000000000000000n, 40000000000000000n] },
  { name: "fraction entered without a leading zero", input: { items: [line(".5", ".02")] }, expected: [1n, 0n, 1n, 0n, 1n] },
];

for (const { name, input, expected, lines } of cases) {
  test(name, () => {
    const result = calculate(input);
    const [subtotal, discount, taxable, tax, total] = expected;
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.totals, { subtotal, discount, taxable, tax, total });
    if (lines) assert.deepEqual(result.lines, lines);
  });
}

const invalid: [string, Partial<CalculationInput>, string][] = [
  ["fixed discount beyond subtotal", { discountMode: "fixed", discount: "45000.01" }, "discount"],
  ["negative fixed discount", { discountMode: "fixed", discount: "-1" }, "discount"],
  ["negative tax", { tax: "-0.1" }, "tax"],
  ["percentage tax above 100", { tax: "100.01" }, "tax"],
  ["percentage discount above 100", { discountMode: "percentage", discount: "101" }, "discount"],
  ["empty active discount", { discountMode: "fixed", discount: "" }, "discount"],
  ["empty tax", { tax: "" }, "tax"],
  ["excess percentage precision", { tax: "5.001" }, "tax"],
  ["empty quantity", { items: [line("", "50")] }, "items.0.quantity"],
  ["zero quantity", { items: [line("0.000", "50")] }, "items.0.quantity"],
  ["negative quantity", { items: [line("-1", "50")] }, "items.0.quantity"],
  ["negative rate", { items: [line("1", "-50")] }, "items.0.rate"],
  ["empty rate", { items: [line("1", " ")] }, "items.0.rate"],
  ["excess quantity precision", { items: [line("1.0001", "1")] }, "items.0.quantity"],
  ["excess rate precision", { items: [line("1", "0.001")] }, "items.0.rate"],
  ["scientific notation", { items: [line("1e3", "1")] }, "items.0.quantity"],
  ["malformed decimal", { items: [line("1", "1.2.3")] }, "items.0.rate"],
  ["comma separators", { items: [line("1", "1,000")] }, "items.0.rate"],
  ["NaN", { items: [line("NaN", "1")] }, "items.0.quantity"],
  ["Infinity", { items: [line("Infinity", "1")] }, "items.0.quantity"],
  ["too-large quantity", { items: [line("1000000.001", "1")] }, "items.0.quantity"],
  ["too-large rate", { items: [line("1", "1000000.01")] }, "items.0.rate"],
  ["overflow attempt", { items: [line("1", "900719925474099999999999999999999")] }, "items.0.rate"],
  ["no lines", { items: [] }, "items"],
  ["beyond maximum count", { items: Array.from({ length: MAX_ITEMS + 1 }, () => line("1", "1")) }, "items"],
];

for (const [name, input, field] of invalid) {
  test(name, () => {
    const result = calculate(input);
    assert.equal(result.totals, null);
    assert.ok(result.errors[field], field);
  });
}

test("formats exact two-decimal currency values, including large INR grouping", () => {
  assert.equal(formatMoney(4779000n, "INR"), "₹47,790.00");
  assert.equal(formatMoney(100005n, "USD"), "$1,000.05");
  assert.equal(formatMoney(100005n, "EUR"), "€1,000.05");
  assert.equal(formatMoney(100005n, "GBP"), "£1,000.05");
  assert.equal(formatMoney(40000000000000000n, "INR"), "₹40,00,00,00,00,00,000.00");
});

test("validates leap days and rejects impossible calendar dates", () => {
  for (const date of ["2024-02-29", "2000-02-29", "0001-01-01", "9999-12-31"]) assert.ok(isCalendarDate(date), date);
  for (const date of ["", "1900-02-29", "2026-02-30", "2026-04-31", "2026-00-01", "2026-13-01", "2026-01-00", "0000-01-01", "2026-1-01", "2026-01-01T00:00:00Z"]) assert.equal(isCalendarDate(date), false, date);
  assert.equal(formatDate("2024-02-29"), "Feb 29, 2024");
});

test("requires parties, dates, number and item details", () => {
  const result = validateInvoice(blankInvoice());
  assert.equal(result.valid, null);
  for (const field of ["business.name", "client.name", "issue", "due", "number", "items.0.description", "items.0.rate"]) assert.ok(result.errors[field], field);
});

test("validates due date ordering and supplied email", () => {
  const sample = sampleInvoice();
  sample.due = "2026-11-30";
  sample.client.email = "invalid-email";
  const result = validateInvoice(sample);
  assert.equal(result.valid, null);
  assert.ok(result.errors.due);
  assert.ok(result.errors["client.email"]);
});

test("preserves supported text and rejects unsupported PDF characters", () => {
  const sample = sampleInvoice();
  sample.notes = "Café — ₹ € £\nŁódź";
  assert.equal(validateInvoice(sample).valid?.invoice.notes, sample.notes);
  for (const notes of ["📄", "東京", "हिन्दी", "e\u0301", "x\ty"]) {
    sample.notes = notes;
    assert.match(validateInvoice(sample).errors.notes, /supported Latin/);
  }
});

test("the deterministic sample is valid with the expected total", () => {
  const result = validateInvoice(sampleInvoice());
  assert.deepEqual(result.valid?.lines, [1500000n, 2500000n, 500000n]);
  assert.equal(result.valid?.totals.total, 4779000n);
});
