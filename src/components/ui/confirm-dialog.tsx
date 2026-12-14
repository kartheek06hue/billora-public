"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { RotateCcw } from "lucide-react";
import type { RefObject } from "react";

export function ConfirmDialog({ action, returnFocus, onCancel, onConfirm }: {
  action: "reset" | "sample" | null;
  returnFocus: RefObject<HTMLElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const resetting = action === "reset";
  return (
    <AlertDialog.Root open={action !== null} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dialog-overlay" />
        <AlertDialog.Content
          className="dialog"
          onEscapeKeyDown={(event) => { event.preventDefault(); onCancel(); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus(); }}
        >
          <span className="section-icon"><RotateCcw size={20} /></span>
          <AlertDialog.Title>{resetting ? "Reset invoice?" : "Replace with sample invoice?"}</AlertDialog.Title>
          <AlertDialog.Description>
            {resetting
              ? "This clears the invoice details and logo in this tab. PDFs you’ve downloaded will stay on your device."
              : "The fictional sample will replace the details and logo currently in this tab."}
          </AlertDialog.Description>
          <div className="dialog-actions">
            <AlertDialog.Cancel className="button button-neutral">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className={`button ${resetting ? "button-danger" : "button-primary"}`} onClick={onConfirm}>
              {resetting ? "Reset invoice" : "Load sample"}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
