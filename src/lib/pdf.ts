import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { DISCLAIMER, formatDate, totalRows } from "./invoice.ts";
import type { Party, ValidInvoice } from "./invoice.ts";
import { formatMoney } from "./money.ts";

const margin = 16;
const width = 178;
const bottom = 273;
const fontName = "BilloraSans";
const ink = "#0f172a";
const slate = "#475569";
const purple = "#4338ca";

async function fontData(file: string) {
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/fonts/${file}`);
  if (!response.ok) throw new Error("The document font could not be loaded.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return btoa(String.fromCharCode(...bytes));
}

function partyLines(doc: jsPDF, party: Party) {
  return [party.name, party.address, party.email, party.taxId && `Tax ID ${party.taxId}`]
    .flatMap((value, index) => {
      if (!value) return [];
      const bold = index === 0;
      doc.setFont(fontName, bold ? "bold" : "normal").setFontSize(bold ? 10 : 9);
      const wrapped: string[] = doc.splitTextToSize(value, 82);
      return wrapped.map((text) => ({ text, bold }));
    });
}

function fileName(number: string) {
  const safe = number.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^[-_]+|[-_]+$/g, "").slice(0, 42);
  return `invoice-${safe || "billora"}.pdf`;
}

export async function downloadInvoice({ invoice, lines, rates, totals }: ValidInvoice) {
  const [regular, bold] = await Promise.all([fontData("billora-regular.ttf"), fontData("billora-bold.ttf")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  doc.setLineHeightFactor(1.45);
  doc.setProperties({ title: "Billora demonstration invoice", creator: "Billora" });
  doc.addFileToVFS("billora-regular.ttf", regular);
  doc.addFileToVFS("billora-bold.ttf", bold);
  doc.addFont("billora-regular.ttf", fontName, "normal");
  doc.addFont("billora-bold.ttf", fontName, "bold");
  const money = (minor: bigint) => formatMoney(minor, invoice.currency);
  let y = 24;

  doc.setFillColor(purple).rect(margin, 14, width, 1, "F");
  if (invoice.logo) {
    const { dataUrl, width: imageWidth, height: imageHeight } = invoice.logo;
    const scale = Math.min(39 / imageWidth, 14 / imageHeight);
    doc.addImage(dataUrl, "PNG", margin, y - 3, imageWidth * scale, imageHeight * scale);
    y += 16;
  }
  doc.setFont(fontName, "bold").setFontSize(26).setTextColor(ink).text("INVOICE", margin, y + 5);
  doc.setFont(fontName, "bold").setFontSize(11).setTextColor(purple);
  const numberLines: string[] = doc.splitTextToSize(`#${invoice.number.replace(/^#/, "")}`, 102);
  doc.text(numberLines, margin, y + 12);
  doc.setFont(fontName, "normal").setFontSize(9).setTextColor(slate);
  doc.text(`Issue date  ${formatDate(invoice.issue)}`, margin + width, y + 1, { align: "right" });
  doc.text(`Due date  ${formatDate(invoice.due)}`, margin + width, y + 7, { align: "right" });
  y += 20 + (numberLines.length - 1) * 5;
  doc.setDrawColor("#e2e8f0").line(margin, y, margin + width, y);
  y += 8;
  const from = partyLines(doc, invoice.business);
  const billTo = partyLines(doc, invoice.client);
  function partyHeadings() {
    doc.setFont(fontName, "bold").setFontSize(8).setTextColor(purple);
    doc.text("FROM", margin, y).text("BILL TO", margin + 94, y);
    y += 6;
  }

  partyHeadings();
  for (let index = 0; index < Math.max(from.length, billTo.length); index++) {
    if (y + 5 > bottom) {
      doc.addPage();
      y = 22;
      partyHeadings();
    }
    for (const [line, x] of [[from[index], margin], [billTo[index], margin + 94]] as const) {
      if (!line?.text) continue;
      doc.setFont(fontName, line.bold ? "bold" : "normal").setFontSize(line.bold ? 10 : 9)
        .setTextColor(line.bold ? ink : slate).text(line.text, x, y);
    }
    y += 4.8;
  }
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { top: 18, right: margin, bottom: 297 - bottom, left: margin },
    head: [["Description", "Qty", "Unit rate", "Amount"]],
    body: invoice.items.map((item, index) => [
      item.description,
      item.quantity,
      money(rates[index]),
      money(lines[index]),
    ]),
    showHead: "everyPage",
    rowPageBreak: "avoid",
    willDrawPage: ({ table, cursor, pageNumber, settings }) => {
      if (pageNumber !== 1 || !cursor || cursor.y <= settings.margin.top) return;
      // Keep the header with the first row using AutoTable’s measured heights.
      const firstRowBottom = cursor.y + table.getHeadHeight(table.columns) + table.body[0].height;
      if (firstRowBottom > bottom) {
        doc.addPage();
        cursor.y = settings.margin.top;
      }
    },
    theme: "striped",
    styles: { font: fontName, fontSize: 9, textColor: [15, 23, 42], cellPadding: 3, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: [238, 236, 253], textColor: [55, 48, 163], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 75 }, 1: { cellWidth: 21, halign: "right" },
      2: { cellWidth: 35, halign: "right" }, 3: { cellWidth: 47, halign: "right" },
    },
  });
  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 9;

  function reserve(height: number) {
    if (y + height > bottom) {
      doc.addPage();
      y = 22;
    }
  }

  reserve(46);
  const totalLeft = margin + 86;
  const right = margin + width;
  for (const row of totalRows(invoice, totals)) {
    doc.setFont(fontName, "normal").setFontSize(9).setTextColor(slate).text(row.label, totalLeft, y);
    doc.setTextColor(ink).text(`${row.deduction && row.amount > 0n ? "−" : ""}${money(row.amount)}`, right, y, { align: "right" });
    y += 6;
  }
  doc.setFillColor("#eeecfd").roundedRect(totalLeft - 4, y - 2, right - totalLeft + 7, 12, 2, 2, "F");
  doc.setFont(fontName, "bold").setFontSize(10).setTextColor(purple).text(`Total due (${invoice.currency})`, totalLeft, y + 5);
  doc.setFontSize(13).text(money(totals.total), right, y + 5, { align: "right" });
  y += 20;

  for (const [label, value] of [["Notes", invoice.notes], ["Payment terms", invoice.terms]]) {
    if (!value) continue;
    doc.setFont(fontName, "normal").setFontSize(9);
    const wrapped: string[] = doc.splitTextToSize(value, width);
    reserve(11);
    doc.setFont(fontName, "bold").setFontSize(9).setTextColor(purple).text(label, margin, y);
    y += 5;
    doc.setFont(fontName, "normal").setTextColor(ink);
    for (const line of wrapped) {
      reserve(5);
      doc.text(line, margin, y);
      y += 4.7;
    }
    y += 5;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page).setDrawColor("#e2e8f0").line(margin, 281, right, 281);
    doc.setFont(fontName, "bold").setFontSize(7.5).setTextColor(purple).text(DISCLAIMER, margin, 287);
    doc.setFont(fontName, "normal").setTextColor(slate).text(`Page ${page} of ${pages}`, right, 287, { align: "right" });
  }

  doc.save(fileName(invoice.number));
}
