import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen, Calculator, FileDown, ShieldCheck } from "lucide-react";

export const metadata: Metadata = { title: "Invoice Guide" };

export default function GuidePage() {
  return (
    <main id="main" className="guide-width guide">
      <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to workspace</Link>
      <h1>Invoice guide</h1>
      <p className="guide-intro">Build your invoice, check the totals, and export a multi-page A4 PDF from your browser.</p>
      <nav className="guide-index" aria-label="On this page">
        <a href="#start">Getting started</a><a href="#calculations">Calculations</a><a href="#pdf">PDF & logo</a><a href="#privacy">Privacy</a>
      </nav>
      <section id="start" className="guide-card">
        <div className="card-heading"><span className="section-icon"><BookOpen size={18} /></span><h2>Getting started</h2></div>
        <ol>
          <li>Start with the fictional sample or select <strong>Reset</strong> for a blank invoice.</li>
          <li>Enter the invoice number, business and client names, and valid issue and due dates. The due date must be on or after the issue date.</li>
          <li>Add at least one item with a description, a positive quantity and a unit rate. Zero-priced items are supported.</li>
          <li>Choose INR, USD, EUR or GBP. Changing currency updates formatting without converting amounts.</li>
          <li>Add optional branding, notes and payment terms. Review the live preview, then select <strong>Download PDF</strong>.</li>
        </ol>
      </section>
      <section id="calculations" className="guide-card">
        <div className="card-heading"><span className="section-icon"><Calculator size={18} /></span><h2>How totals are calculated</h2></div>
        <ol>
          <li>Multiply each quantity by its unit rate and round each line to the nearest minor unit. An exact half rounds up (0.005 becomes 0.01).</li>
          <li>Add the rounded lines to get the subtotal. Apply the fixed or percentage discount to that subtotal and round half up to two decimal places.</li>
          <li>Subtract the discount to get the taxable amount. Apply the illustrative tax and round half up to two decimal places.</li>
          <li>Add the rounded tax to the taxable amount. A 100% discount makes both the taxable amount and tax zero.</li>
        </ol>
        <p>Use 1–200 line items. Quantities support up to three decimal places and a maximum of 1,000,000. Unit rates support up to two decimal places and a maximum of 1,000,000.00. Discounts and illustrative tax percentages accept 0–100% with up to two decimals. A fixed discount supports two decimal places and cannot exceed the subtotal.</p>
        <p>Use a period for decimals. Enter plain, non-negative numbers without grouping separators or scientific notation.</p>
      </section>
      <section id="pdf" className="guide-card">
        <div className="card-heading"><span className="section-icon"><FileDown size={18} /></span><h2>PDF, logo and text support</h2></div>
        <p>The PDF uses selectable text and repeats the item headings when the table spans pages. Notes and terms can continue on later pages.</p>
        <p>Upload a local PNG, JPEG or WebP up to 2 MB and 4,096 × 4,096 pixels. Billora converts it to a PNG, preserves its aspect ratio and omits original image metadata.</p>
        <p>Document text supports Basic Latin, Latin-1 Supplement and Latin Extended-A printable characters, common smart punctuation and ₹, $, € and £. Use precomposed accents such as é. Emoji, combining marks, and other scripts require a different PDF font and layout engine. Invalid characters are highlighted before export.</p>
      </section>
      <section id="privacy" className="guide-card">
        <div className="card-heading"><span className="section-icon"><ShieldCheck size={18} /></span><h2>Privacy and demo limits</h2></div>
        <p>Invoice fields and logos stay in this tab’s memory. Reloading restores the fictional sample. Reset clears the current form after confirmation if you have edited it. Downloaded PDFs stay on your device after a reset or reload.</p>
        <p>Billora is a fictional portfolio demonstration. Every PDF is marked <strong>DEMONSTRATION ONLY — NOT A TAX INVOICE</strong>. The illustrative tax calculation does not implement GST, VAT or other jurisdiction-specific rules.</p>
      </section>
    </main>
  );
}
