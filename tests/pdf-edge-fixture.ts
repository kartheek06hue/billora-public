function wideField(prefix: string, suffix: string, length: number) {
  return prefix + "W".repeat(length - prefix.length - suffix.length) + suffix;
}

function fullAddress(lines: string[], end: string) {
  const start = lines.join("\n") + "\n";
  return wideField(start + "Building reference ", "\n" + end, 360);
}

function numberedLines(label: string, count: number, note: string) {
  return Array.from({ length: count }, (_, index) =>
    `${label}-${String(index + 1).padStart(2, "0")} ${note}`);
}

export function boundaryNotes(count: number) {
  return numberedLines("BoundaryNote", count, "Fictional handoff line.").join("\n");
}

export const boundaryTerms = numberedLines("BoundaryTerm", 54, "Fictional payment.").join("\n");

export const maximumInvoice = {
  number: wideField("DEMO-", "-END", 42),
  business: {
    name: wideField("North Studio Démo ", " NORTH-END", 100),
    address: fullAddress([
      "Attn Fictional Studio Operations", "24 North Avenue, Design Wing, Suite Twelve",
      "Floor 8, Demonstration Square", "Mumbai Demo District, India",
    ], "North address end."),
    email: "north-invoices@studio-north.example",
    tax: wideField("DEMO-NORTH-TAX-", "-NEND", 64),
  },
  client: {
    name: wideField("Café Client Démo ", " CLIENT-END", 100),
    address: fullAddress([
      "Attn Fictional Prototype Accounts", "18 Market Lane, Catalogue Wing, Suite Nine",
      "Floor 3, Demonstration Court", "Bengaluru Demo District, India",
    ], "Client address end."),
    email: "client-accounts@prototype-client.example",
    tax: wideField("DEMO-CLIENT-TAX-", "-CEND", 64),
  },
  descriptions: ["Design", "Development", "Maintenance"].map((label) =>
    wideField(`${label}: fictional invoice line\n`, `\n${label} description end.`, 500)),
  notes: wideField(numberedLines("EdgeNote", 46, "Fictional design handoff.").join("\n") + "\n", "\nEdge notes end.", 2000),
  terms: wideField(numberedLines("EdgeTerm", 48, "Fictional payment terms.").join("\n") + "\n", "\nEdge terms end.", 2000),
};
