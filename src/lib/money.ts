export const currencies = ["INR", "USD", "EUR", "GBP"] as const;
export type Currency = (typeof currencies)[number];
export type DiscountMode = "none" | "percentage" | "fixed";

export const MAX_ITEMS = 200;
export const MAX_QUANTITY = 1_000_000_000n; // thousandths
export const MAX_RATE = 100_000_000n; // minor units
export const MAX_PERCENT = 10_000n; // basis points
const QUANTITY_SCALE = 1_000n;
const PERCENT_SCALE = 10_000n;
const MAX_SUBTOTAL = BigInt(MAX_ITEMS) * MAX_QUANTITY * MAX_RATE / QUANTITY_SCALE;

type DecimalRule = { places: number; maximum: bigint; range: string; positive?: boolean };
type ParsedDecimal = { value: bigint; error?: never } | { value?: never; error: string };

function decimal(input: string, rule: DecimalRule): ParsedDecimal {
  const text = input.trim();
  if (!text) return { error: "Enter a value." };
  if (text.startsWith("-")) return { error: "Enter a non-negative value." };
  if (text.length > 20 || !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) {
    return { error: "Enter a plain decimal number." };
  }
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > rule.places) {
    return { error: `Use up to ${rule.places} decimal places.` };
  }
  const value = BigInt((whole || "0") + fraction.padEnd(rule.places, "0"));
  if (rule.positive && value === 0n) return { error: "Quantity must be greater than zero." };
  if (value > rule.maximum) return { error: rule.range };
  return { value };
}

function roundHalfUp(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor;
}

export type Totals = {
  subtotal: bigint;
  discount: bigint;
  taxable: bigint;
  tax: bigint;
  total: bigint;
};
export type LineInput = { quantity: string; rate: string };
export type CalculationInput = {
  items: LineInput[];
  discountMode: DiscountMode;
  discount: string;
  tax: string;
};

const percentRule = { places: 2, maximum: MAX_PERCENT, range: "Enter a percentage from 0 to 100." };
const quantityRule = { places: 3, maximum: MAX_QUANTITY, range: "Maximum quantity is 1,000,000.", positive: true };
const rateRule = { places: 2, maximum: MAX_RATE, range: "Maximum unit rate is 1,000,000.00." };

export function calculateInvoice(input: CalculationInput) {
  const errors: Record<string, string> = {};
  if (!input.items.length || input.items.length > MAX_ITEMS) {
    errors.items = `Enter between 1 and ${MAX_ITEMS} line items.`;
  }
  const rates: (bigint | null)[] = [];
  const lines = input.items.slice(0, MAX_ITEMS).map((item, index) => {
    const quantity = decimal(item.quantity, quantityRule);
    const rate = decimal(item.rate, rateRule);
    rates.push(rate.value ?? null);
    if (quantity.error) errors[`items.${index}.quantity`] = quantity.error;
    if (rate.error) errors[`items.${index}.rate`] = rate.error;
    return quantity.value === undefined || rate.value === undefined
      ? null
      : roundHalfUp(quantity.value * rate.value, QUANTITY_SCALE);
  });
  const subtotal = lines.reduce<bigint>((sum, line) => sum + (line ?? 0n), 0n);
  const discount = input.discountMode === "none" ? { value: 0n } : decimal(input.discount,
    input.discountMode === "percentage" ? percentRule : {
      places: 2, maximum: MAX_SUBTOTAL, range: "Fixed discount exceeds the maximum supported subtotal.",
    });
  const tax = decimal(input.tax, percentRule);
  if (discount.error) errors.discount = discount.error;
  if (tax.error) errors.tax = tax.error;
  if (discount.value !== undefined && input.discountMode === "fixed" &&
      lines.every((line) => line !== null) && discount.value > subtotal) {
    errors.discount = "Fixed discount cannot exceed the subtotal.";
  }
  const discountValue = discount.value ?? 0n;
  const discountAmount = input.discountMode === "percentage"
    ? roundHalfUp(subtotal * discountValue, PERCENT_SCALE) : discountValue;
  const taxable = subtotal - discountAmount;
  const taxAmount = roundHalfUp(taxable * (tax.value ?? 0n), PERCENT_SCALE);
  const totals: Totals | null = Object.keys(errors).length ? null : {
    subtotal, discount: discountAmount, taxable, tax: taxAmount, total: taxable + taxAmount,
  };
  return { lines, rates, errors, totals };
}

const formats = Object.fromEntries(currencies.map((currency) => [
  currency, new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency, currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }),
])) as Record<Currency, Intl.NumberFormat>;

export function formatMoney(minor: bigint, currency: Currency) {
  const fraction = String(minor % 100n).padStart(2, "0");
  return formats[currency].formatToParts(minor / 100n)
    .map((part) => part.type === "fraction" ? fraction : part.value).join("");
}
