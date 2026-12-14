import { Building2, CalendarDays, ChevronDown, CirclePercent, FileText, ImagePlus, List, Plus, Trash2, UsersRound, X } from "lucide-react";
import type { ChangeEvent, ComponentProps, ReactNode } from "react";
import { LIMITS, totalRows } from "../lib/invoice.ts";
import type { Invoice, Party, validateInvoice } from "../lib/invoice.ts";
import { LOGO_TYPES } from "../lib/logo.ts";
import { currencies, formatMoney, MAX_ITEMS } from "../lib/money.ts";

type SetField = <K extends keyof Invoice>(key: K, value: Invoice[K]) => void;
type EditorProps = {
  invoice: Invoice;
  result: ReturnType<typeof validateInvoice>;
  showErrors: boolean;
  update: SetField;
  onParty: (party: "business" | "client", key: keyof Party, value: string) => void;
  onItem: (id: string, key: "description" | "quantity" | "rate", value: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onLogo: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveLogo: () => void;
  logoBusy: boolean;
  logoError: string;
};
type FieldProps = {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  multiline?: boolean;
  optional?: boolean;
  wide?: boolean;
} & Pick<ComponentProps<"input">, "type" | "placeholder" | "maxLength" | "inputMode" | "disabled">;

function Field({ id, label, value, onValue, error, multiline, optional, wide, ...input }: FieldProps) {
  const feedback = error ? `${id}-error` : undefined;
  const control = {
    id, value, "aria-invalid": error ? true as const : undefined, "aria-describedby": feedback,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onValue(event.target.value),
  };
  return (
    <div className={`field ${wide ? "field-wide" : ""}`}>
      <label htmlFor={id}>{label}{optional && <span className="optional">Optional</span>}</label>
      {multiline
        ? <textarea {...control} placeholder={input.placeholder} maxLength={input.maxLength} rows={2} />
        : <input {...input} {...control} autoComplete="off" spellCheck={false} />}
      {error && <span id={feedback} className="field-error">{error}</span>}
    </div>
  );
}

function SelectField({ id, label, value, onValue, children, hint }: {
  id: string; label: string; value: string; onValue: (value: string) => void; children: ReactNode; hint?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select id={id} value={value} onChange={(event) => onValue(event.target.value)} aria-describedby={hint ? `${id}-hint` : undefined}>{children}</select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
      {hint && <small id={`${id}-hint`} className="field-hint">{hint}</small>}
    </div>
  );
}

function Section({ id, title, icon, children, action }: {
  id: string; title: string; icon: ReactNode; children: ReactNode; action?: ReactNode;
}) {
  return (
    <section className="editor-card" aria-labelledby={id}>
      <div className="card-heading">
        <span className="section-icon" aria-hidden="true">{icon}</span>
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

const currencyLabel = { INR: "INR · Indian Rupee", USD: "USD · US Dollar", EUR: "EUR · Euro", GBP: "GBP · British Pound" };

export function InvoiceEditor({
  invoice, result, showErrors, update, onParty, onItem, onAdd, onRemove, onLogo, onRemoveLogo, logoBusy, logoError,
}: EditorProps) {
  const error = (key: string, current?: string) =>
    showErrors || Boolean(current?.trim()) ? result.errors[key] : undefined;
  const money = (minor: bigint) => formatMoney(minor, invoice.currency);
  return (
    <form className="editor" noValidate onSubmit={(event) => event.preventDefault()}>
      <Section id="details-heading" title="Invoice details" icon={<FileText size={18} />}>
        <div className="field-grid">
          <Field id="number" label="Invoice number" value={invoice.number} onValue={(value) => update("number", value)} placeholder="INV-001" maxLength={LIMITS.number} error={error("number", invoice.number)} />
          <SelectField id="currency" label="Currency" value={invoice.currency} onValue={(value) => update("currency", value as Invoice["currency"])} hint="Amounts are never converted.">
            {currencies.map((currency) => <option key={currency} value={currency}>{currencyLabel[currency]}</option>)}
          </SelectField>
          <Field id="issue" label="Issue date" type="date" value={invoice.issue} onValue={(value) => update("issue", value)} error={error("issue", invoice.issue)} />
          <Field id="due" label="Due date" type="date" value={invoice.due} onValue={(value) => update("due", value)} error={error("due", invoice.due)} />
        </div>
      </Section>

      <Section id="parties-heading" title="Business & client" icon={<UsersRound size={18} />}>
        <div className="party-grid">
          {(["business", "client"] as const).map((side) => (
            <fieldset key={side}>
              <legend>{side === "business" ? <Building2 size={14} /> : <UsersRound size={14} />}{side === "business" ? "From your business" : "Bill to client"}</legend>
              {([
                ["name", side === "business" ? "Business name" : "Client name", side === "business" ? "Your business name" : "Client or company name"],
                ["address", "Address", "Street, city, country"],
                ["email", "Email", "name@example.example"],
                ["taxId", "Tax ID", "Identification number"],
              ] as const).map(([key, label, placeholder]) => (
                <Field key={key} id={`${side}.${key}`} label={label} optional={key !== "name"} placeholder={placeholder}
                  value={invoice[side][key]} multiline={key === "address"} type={key === "email" ? "email" : "text"}
                  maxLength={LIMITS[key]} error={error(`${side}.${key}`, invoice[side][key])}
                  onValue={(value) => onParty(side, key, value)} />
              ))}
            </fieldset>
          ))}
        </div>
      </Section>

      <Section id="items-heading" title="Line items" icon={<List size={18} />}
        action={<button className="button button-soft add-item" type="button" disabled={invoice.items.length >= MAX_ITEMS} onClick={onAdd}><Plus size={16} /> Add item</button>}>
        <div className="items">
          {invoice.items.map((item, index) => {
            const amount = result.lines[index];
            const key = `items.${index}`;
            return (
              <div className="item-row" key={item.id} role="group" aria-label={`Item ${index + 1}`}>
                <Field id={`${key}.description`} value={item.description} label="Description" multiline maxLength={LIMITS.description}
                  placeholder="Service or product" error={error(`${key}.description`, item.description)} onValue={(value) => onItem(item.id, "description", value)} />
                <Field id={`${key}.quantity`} value={item.quantity} label="Qty" inputMode="decimal" maxLength={24}
                  placeholder="1" error={error(`${key}.quantity`, item.quantity)} onValue={(value) => onItem(item.id, "quantity", value)} />
                <Field id={`${key}.rate`} value={item.rate} label="Unit rate" inputMode="decimal" maxLength={24}
                  placeholder="0.00" error={error(`${key}.rate`, item.rate)} onValue={(value) => onItem(item.id, "rate", value)} />
                <div className="item-amount"><span>Amount</span><strong>{amount == null ? "—" : money(amount)}</strong></div>
                <button type="button" className="icon-button remove-item" aria-label={`Remove item ${index + 1}`} onClick={() => onRemove(item.id)}><Trash2 size={16} /></button>
              </div>
            );
          })}
          {!invoice.items.length && <p className="field-hint">Add a line item to start calculating.</p>}
          {showErrors && result.errors.items && <p className="field-error">{result.errors.items}</p>}
        </div>
      </Section>

      <Section id="adjustments-heading" title="Discount & tax" icon={<CirclePercent size={18} />}>
        <div className="field-grid adjustments-fields">
          <SelectField id="discount-mode" label="Discount type" value={invoice.discountMode} onValue={(value) => update("discountMode", value as Invoice["discountMode"])}>
            <option value="none">No discount</option><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option>
          </SelectField>
          <Field id="discount" label={invoice.discountMode === "fixed" ? "Discount amount" : "Discount (%)"}
            disabled={invoice.discountMode === "none"} value={invoice.discountMode === "none" ? "" : invoice.discount}
            onValue={(value) => update("discount", value)} inputMode="decimal" placeholder="0" maxLength={24} error={error("discount", invoice.discount)} />
          <Field id="tax" label="Illustrative tax (%)" value={invoice.tax} onValue={(value) => update("tax", value)} inputMode="decimal"
            placeholder="0" maxLength={24} error={error("tax", invoice.tax)} />
        </div>
        <p className="field-hint adjustment-hint">Tax is calculated after discount.</p>
        {result.totals && (
          <dl className="calculation-summary">
            {totalRows(invoice, result.totals).map(({ label, amount, deduction }) => (
              <div key={label}><dt>{label}</dt><dd>{deduction && amount > 0n ? "−" : ""}{money(amount)}</dd></div>
            ))}
            <div className="calculation-total"><dt>Total due</dt><dd>{money(result.totals.total)}</dd></div>
          </dl>
        )}
      </Section>

      <Section id="custom-heading" title="Branding & notes" icon={<ImagePlus size={18} />}>
        <div className="logo-controls">
          <label className="logo-picker">
            <input type="file" accept={LOGO_TYPES} onChange={onLogo} aria-label="Upload business logo" aria-describedby="logo-hint" />
            <span className="section-icon" aria-hidden="true"><ImagePlus size={17} /></span>
            <span><strong>{logoBusy ? "Processing image…" : invoice.logo ? "Replace logo" : "Upload logo"}</strong>
              <small id="logo-hint">PNG, JPEG or WebP · up to 2 MB</small></span>
          </label>
          {(invoice.logo || logoBusy) && <button type="button" className="icon-button" aria-label="Remove logo" onClick={onRemoveLogo}><X size={17} /></button>}
        </div>
        {logoError && <p role="alert" className="field-error">{logoError}</p>}
        <div className="field-grid notes-fields">
          <Field id="notes" label="Invoice notes" multiline wide optional value={invoice.notes} onValue={(value) => update("notes", value)}
            placeholder="Add a thank-you or project note" maxLength={LIMITS.notes} error={error("notes", invoice.notes)} />
          <Field id="terms" label="Payment terms" multiline wide optional value={invoice.terms} onValue={(value) => update("terms", value)}
            placeholder="Add payment instructions or terms" maxLength={LIMITS.notes} error={error("terms", invoice.terms)} />
        </div>
      </Section>
      <p className="editor-footnote"><CalendarDays size={15} /> Refreshing restores the fictional sample invoice.</p>
    </form>
  );
}
