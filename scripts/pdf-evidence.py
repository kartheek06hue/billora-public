"""Extract PDFs and check page bounds with Poppler.

Run against the Playwright output directory. Copy only representative PDFs and
renders into the private evidence folder.
"""
from pathlib import Path
import re
import shutil
import subprocess
import sys
from xml.etree import ElementTree

SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("test-results")
DEST = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("docs/evidence")
FIXTURES = [
    "sample-inr", "fixed-discount", "usd", "eur", "gbp",
    "logo-and-text", "hundred-items", "zero-total",
]
NS = {"p": "http://www.w3.org/1999/xhtml"}
REPORT = []


def poppler(command, *args):
    return subprocess.check_output([command, *map(str, args)], text=True)


def overlaps(words):
    for index, first in enumerate(words):
        for second in words[index + 1:]:
            x = min(first[2], second[2]) - max(first[0], second[0])
            y = min(first[3], second[3]) - max(first[1], second[1])
            if x > 1 and y > 1:
                yield first, second


DEST.mkdir(parents=True, exist_ok=True)
for fixture in FIXTURES:
    source, = SOURCE.glob(f"**/{fixture}.pdf")
    text = poppler("pdftotext", "-layout", source, "-")
    root = ElementTree.fromstring(poppler("pdftotext", "-bbox", source, "-"))
    pages = root.findall(".//p:page", NS)
    REPORT.append(f"{fixture}: {len(pages)} A4 page(s)")
    for number, page in enumerate(pages, start=1):
        width, height = (float(page.get(key)) for key in ("width", "height"))
        assert abs(width - 595.28) < 0.01 and abs(height - 841.89) < 0.01
        words = [
            tuple(float(word.get(key)) for key in ("xMin", "yMin", "xMax", "yMax"))
            for word in page.findall("p:word", NS)
        ]
        left = min(word[0] for word in words)
        top = min(word[1] for word in words)
        right = max(word[2] for word in words)
        bottom = max(word[3] for word in words)
        collisions = list(overlaps(words))
        assert left >= 40 and top >= 38 and right <= width - 39 and bottom <= height - 20
        assert not collisions, (fixture, number, collisions[:5])
        REPORT.append(
            f"  Page {number}: {len(words)} words, bounds "
            f"({left:.1f}, {top:.1f}) to ({right:.1f}, {bottom:.1f}) pt, no overlapping word boxes"
        )
    if fixture in {"sample-inr", "logo-and-text", "hundred-items"}:
        shutil.copyfile(source, DEST / source.name)
        (DEST / f"{fixture}-extracted.txt").write_text(text, encoding="utf-8")
        pick = {1: "first"} if fixture != "hundred-items" else {1: "first", len(pages) // 2: "middle", len(pages): "final"}
        for number, label in pick.items():
            poppler("pdftoppm", "-r", "112", "-f", number, "-l", number, "-singlefile", "-png", source, DEST / f"{fixture}-{label}")
    if fixture == "sample-inr":
        REPORT.append(poppler("pdffonts", source).rstrip())
    for label in ("Subtotal", "Discount", "Taxable amount", "Illustrative tax", "Total due"):
        match = next(line for line in text.splitlines() if label in line)
        REPORT.append("  " + re.sub(r"\s{2,}", " | ", match.strip()))
    REPORT.append("")

(DEST / "pdf-verification.txt").write_text("\n".join(REPORT), encoding="utf-8")
print("\n".join(REPORT))
