import { CheckCircle2, Eye, FileText, ShieldCheck } from "lucide-react";
import { DISCLAIMER, formatDate, totalRows } from "../lib/invoice.ts";
import type { Invoice, Party, validateInvoice } from "../lib/invoice.ts";
import { formatMoney } from "../lib/money.ts";

function PreviewParty({ title, party }: { title: string; party: Party }) {
  return (
    <div className="paper-party">
      <h3>{title}</h3>
      <strong>{party.name.trim() || "—"}</strong>
      {party.address.trim() && <p>{party.address.trim()}</p>}
      {party.email.trim() && <p>{party.email.trim()}</p>}
      {party.taxId.trim() && <p>Tax ID {party.taxId.trim()}</p>}
    </div>
  );
}

export function InvoicePreview({ invoice, result }: { invoice: Invoice; result: ReturnType<typeof validateInvoice> }) {
  const { currency, notes, terms, logo } = invoice;
  const money = (minor: bigint) => formatMoney(minor, currency);
  const { totals } = result;
  return (
    <>
      <div className="preview-frame">
        <header className="preview-header">
          <div className="preview-heading"><Eye size={17} /><h2>Live preview</h2></div>
          <span className="preview-format"><FileText size={13} /> A4 document</span>
        </header>
        <article className="invoice-paper" aria-label="Invoice document">
          <div className="paper-body">
            <div className="paper-top">
              <div>
                {logo ? (
                  // The normalized local image exists entirely in browser memory.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo.dataUrl} width={logo.width} height={logo.height} className="paper-logo" alt="Business logo" />
                ) : <div className="paper-icon" aria-hidden="true"><FileText size={21} strokeWidth={1.8} /></div>}
                <h3 className="paper-title">INVOICE</h3>
                <p className="paper-number">{invoice.number.trim() ? `#${invoice.number.trim().replace(/^#/, "")}` : "—"}</p>
              </div>
              <dl className="paper-dates">
                <div><dt>Issue date</dt><dd>{formatDate(invoice.issue)}</dd></div>
                <div><dt>Due date</dt><dd>{formatDate(invoice.due)}</dd></div>
              </dl>
            </div>
            <div className="paper-parties">
              <PreviewParty title="From" party={invoice.business} />
              <PreviewParty title="Bill to" party={invoice.client} />
            </div>
            <table className="paper-table" aria-label="Invoice line items">
              <colgroup><col className="paper-description-col" /><col className="paper-quantity-col" /><col /><col /></colgroup>
              <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit rate</th><th scope="col">Amount</th></tr></thead>
              <tbody>
                {invoice.items.map((item, index) => {
                  const amount = result.lines[index];
                  return (
                    <tr key={item.id}>
                      <td>{item.description.trim() || "—"}</td>
                      <td>{result.errors[`items.${index}.quantity`] ? "—" : item.quantity.trim()}</td>
                      <td>{result.rates[index] == null ? "—" : money(result.rates[index])}</td>
                      <td>{amount == null ? "—" : money(amount)}</td>
                    </tr>
                  );
                })}
                {!invoice.items.length && <tr><td colSpan={4}>Add a line item to see it here.</td></tr>}
              </tbody>
            </table>
            {totals ? (
              <dl className="paper-totals">
                {totalRows(invoice, totals).map(({ label, amount, deduction }) => (
                  <div key={label}><dt>{label}</dt><dd>{deduction && amount > 0n ? "−" : ""}{money(amount)}</dd></div>
                ))}
                <div className="paper-grand"><dt>Total due <span>{currency}</span></dt><dd data-testid="preview-total">{money(totals.total)}</dd></div>
              </dl>
            ) : <p className="paper-no-totals">Complete the line items and calculation fields to see totals.</p>}
            {(notes.trim() || terms.trim()) && (
              <div className="paper-notes">
                {notes.trim() && <div><h3>Notes</h3><p>{notes.trim()}</p></div>}
                {terms.trim() && <div><h3>Payment terms</h3><p>{terms.trim()}</p></div>}
              </div>
            )}
          </div>
          <p className="paper-disclaimer">{DISCLAIMER}</p>
        </article>
        <div className="preview-footer">
          <span><span className="live-dot" /> Updates as you edit</span>
          <span className={result.valid ? "export-ready" : ""}>
            {result.valid ? <><CheckCircle2 size={14} /> Ready to export</> : "Draft · fields to review"}
          </span>
        </div>
      </div>
      <div className="privacy-note"><ShieldCheck size={16} /><p>Your invoice stays in this tab. Only the PDF you download is saved to your device.</p></div>
    </>
  );
}
