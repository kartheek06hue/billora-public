import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";

export type Word = { text: string; left: number; top: number; right: number; bottom: number };

export function wordBounds(words: Word[]) {
  expect(words.length).toBeGreaterThan(0);
  return {
    left: Math.min(...words.map((word) => word.left)),
    top: Math.min(...words.map((word) => word.top)),
    right: Math.max(...words.map((word) => word.right)),
    bottom: Math.max(...words.map((word) => word.bottom)),
  };
}

export function wordText(words: Word[]) {
  return [...words].sort((a, b) => a.top - b.top || a.left - b.left).map((word) => word.text).join(" ");
}

export function inspectPdfLayout(path: string, pageCount: number) {
  const tsv = execFileSync("pdftotext", ["-tsv", path, "-"], { encoding: "utf8" });
  const pages: Word[][] = Array.from({ length: pageCount }, () => []);
  for (const row of tsv.trimEnd().split("\n").slice(1)) {
    const [level, page, , , , , left, top, width, height, , text] = row.split("\t");
    if (level !== "5") continue;
    pages[Number(page) - 1].push({
      text, left: Number(left), top: Number(top),
      right: Number(left) + Number(width), bottom: Number(top) + Number(height),
    });
  }
  const summary = pages.map((words, index) => {
    const label = `page ${index + 1}`;
    const body = words.filter((word) => word.top < 796);
    const footer = words.filter((word) => word.top >= 796);
    const bounds = wordBounds(words);
    const bodyBounds = wordBounds(body);
    const footerBounds = wordBounds(footer);
    expect(bounds.left, label).toBeGreaterThanOrEqual(44);
    expect(bounds.right, label).toBeLessThanOrEqual(551);
    expect(bounds.top, label).toBeGreaterThanOrEqual(38);
    expect(bodyBounds.bottom, `${label} content above the footer rule`).toBeLessThanOrEqual(781);
    expect(footerBounds.top, label).toBeGreaterThanOrEqual(800);
    expect(footerBounds.bottom, label).toBeLessThanOrEqual(821);
    expect(wordText(footer), label).toMatch(
      new RegExp(`^DEMONSTRATION ONLY — NOT A TAX INVOICE Page ${index + 1} of ${pageCount}$`),
    );
    const overlaps = [];
    for (const [offset, first] of words.entries()) {
      for (const second of words.slice(offset + 1)) {
        const x = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        const y = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
        if (x > 1 && y > 1) overlaps.push({ first, second });
      }
    }
    expect(overlaps, `${label} word boxes overlap by more than 1 pt in both axes`).toEqual([]);
    return { page: index + 1, bounds, bodyBottom: bodyBounds.bottom, footerTop: footerBounds.top };
  });
  return { pages, summary, tsv };
}
