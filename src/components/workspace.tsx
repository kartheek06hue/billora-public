"use client";

import { Download, Eye, FilePlus2, PencilLine, RotateCcw, ShieldCheck } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, MouseEvent } from "react";
import { blankInvoice, emptyItem, sampleInvoice, validateInvoice } from "../lib/invoice.ts";
import type { Invoice, Party } from "../lib/invoice.ts";
import { normalizeLogo } from "../lib/logo.ts";
import { MAX_ITEMS } from "../lib/money.ts";
import { InvoiceEditor } from "./invoice-editor.tsx";
import { InvoicePreview } from "./invoice-preview.tsx";
import { ConfirmDialog } from "./ui/confirm-dialog.tsx";

type Replacement = "sample" | "reset";

export function Workspace() {
  const [invoice, setInvoice] = useState(sampleInvoice);
  const [dirty, setDirty] = useState(false);
  const [modal, setModal] = useState<Replacement | null>(null);
  const [view, setView] = useState<"editor" | "preview">("editor");
  const [showErrors, setShowErrors] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [status, setStatus] = useState("");
  const trigger = useRef<HTMLElement>(null);
  const logoRequest = useRef(0);
  const exportLock = useRef(false);
  const nextItem = useRef(0);
  const result = useMemo(() => validateInvoice(invoice), [invoice]);
  const errorCount = Object.keys(result.errors).length;

  function edit(apply: (draft: Invoice) => Invoice) {
    setDirty(true);
    setExportError("");
    setInvoice(apply);
  }

  function update<K extends keyof Invoice>(key: K, value: Invoice[K]) {
    edit((draft) => ({ ...draft, [key]: value }));
  }

  function updateParty(side: "business" | "client", key: keyof Party, value: string) {
    edit((draft) => ({ ...draft, [side]: { ...draft[side], [key]: value } }));
  }

  function updateItem(id: string, key: "description" | "quantity" | "rate", value: string) {
    edit((draft) => ({ ...draft, items: draft.items.map((item) => item.id === id ? { ...item, [key]: value } : item) }));
  }

  function addItem() {
    const item = emptyItem(`item-${nextItem.current++}`);
    edit((draft) => draft.items.length >= MAX_ITEMS ? draft : { ...draft, items: [...draft.items, item] });
    setStatus(`Item ${invoice.items.length + 1} added.`);
    requestAnimationFrame(() => document.getElementById(`items.${invoice.items.length}.description`)?.focus());
  }

  function removeItem(id: string) {
    const index = invoice.items.findIndex((item) => item.id === id);
    edit((draft) => ({ ...draft, items: draft.items.filter((item) => item.id !== id) }));
    setStatus(`Item ${index + 1} removed.`);
    requestAnimationFrame(() => {
      const buttons = document.querySelectorAll<HTMLButtonElement>(".remove-item");
      (buttons[Math.min(index, buttons.length - 1)] ?? document.querySelector<HTMLButtonElement>(".add-item"))?.focus();
    });
  }

  async function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const request = ++logoRequest.current;
    setLogoBusy(true);
    setLogoError("");
    try {
      const logo = await normalizeLogo(file);
      if (request !== logoRequest.current) return;
      update("logo", logo);
      setStatus("Business logo added.");
    } catch (error) {
      if (request === logoRequest.current) setLogoError(error instanceof Error ? error.message : "The image could not be processed.");
    } finally {
      if (request === logoRequest.current) setLogoBusy(false);
    }
  }

  function removeLogo() {
    ++logoRequest.current;
    setLogoBusy(false);
    setLogoError("");
    update("logo", null);
    setStatus("Business logo removed.");
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".logo-picker input")?.focus());
  }

  function replace(action: Replacement) {
    ++logoRequest.current;
    setLogoBusy(false);
    setLogoError("");
    setExportError("");
    setShowErrors(false);
    setDirty(false);
    setInvoice(action === "sample" ? sampleInvoice() : blankInvoice());
    setStatus(action === "sample" ? "Sample invoice loaded." : "Invoice cleared.");
  }

  function requestReplace(action: Replacement, event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    if (dirty || logoBusy) setModal(action);
    else replace(action);
  }

  async function download() {
    if (logoBusy || exportLock.current) return;
    setExportError("");
    if (!result.valid) {
      setShowErrors(true);
      setView("editor");
      setStatus(`Review ${errorCount} ${errorCount === 1 ? "field" : "fields"} before downloading.`);
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('.editor [aria-invalid="true"], .editor .items:has(.field-error) .add-item');
        (first ?? document.querySelector<HTMLElement>(".add-item"))?.focus();
      });
      return;
    }
    exportLock.current = true;
    setExporting(true);
    setStatus("Generating PDF.");
    try {
      const { downloadInvoice } = await import("../lib/pdf");
      await downloadInvoice(result.valid);
      setStatus("PDF downloaded.");
    } catch {
      setExportError("The PDF could not be generated. Try Download PDF again.");
      setStatus("");
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }

  return (
    <main id="main" className="site-width workspace">
      <div className="workspace-heading">
        <div className="workspace-title">
          <h1>Invoice generator</h1>
          <p>Create, customize, and download a professional invoice.</p>
        </div>
        <div className="workspace-actions">
          <button type="button" className="button button-neutral" onClick={(event) => requestReplace("sample", event)}><FilePlus2 size={16} /> Load sample</button>
          <button type="button" className="button button-neutral" onClick={(event) => requestReplace("reset", event)}><RotateCcw size={16} /> Reset</button>
          <button type="button" className="button button-primary download" disabled={exporting || logoBusy} onClick={download}>
            <Download size={17} /> {exporting ? "Generating PDF…" : "Download PDF"}
          </button>
        </div>
      </div>
      {exportError && <p className="banner-error" role="alert">{exportError}</p>}
      {showErrors && !result.valid && <p className="banner-error">Review the highlighted fields to download your invoice.</p>}
      <div className="mobile-views" role="group" aria-label="Workspace view">
        <button type="button" aria-pressed={view === "editor"} aria-controls="invoice-editor" onClick={() => setView("editor")}><PencilLine size={16} /> Editor</button>
        <button type="button" aria-pressed={view === "preview"} aria-controls="invoice-preview" onClick={() => setView("preview")}><Eye size={16} /> Preview</button>
      </div>
      <div className="workspace-grid" data-view={view}>
        <div id="invoice-editor" className="editor-column">
          <InvoiceEditor invoice={invoice} result={result} showErrors={showErrors} update={update}
            onParty={updateParty} onItem={updateItem} onAdd={addItem} onRemove={removeItem} onLogo={uploadLogo}
            onRemoveLogo={removeLogo} logoBusy={logoBusy} logoError={logoError} />
        </div>
        <aside id="invoice-preview" className="preview-column" aria-label="Live invoice preview">
          <InvoicePreview invoice={invoice} result={result} />
        </aside>
      </div>
      <footer className="workspace-footer"><ShieldCheck size={15} /> Browser-only invoice builder <span>·</span> Portfolio demo</footer>
      <p className="sr-only" role="status">{status}</p>
      <ConfirmDialog action={modal} returnFocus={trigger} onCancel={() => setModal(null)} onConfirm={() => {
        if (modal) replace(modal);
        setModal(null);
      }} />
    </main>
  );
}
