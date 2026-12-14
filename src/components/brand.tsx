import Link from "next/link";
import { ArrowUpRight, BookOpen, ReceiptText } from "lucide-react";

export function BrandMark({ className = "" }: { className?: string }) {
  return <span className={`brand-mark ${className}`} aria-hidden="true"><ReceiptText size={21} strokeWidth={2.15} /></span>;
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-width header-inner">
        <Link prefetch={false} href="/" className="brand" aria-label="Billora workspace">
          <BrandMark />
          <span>Billora<span className="brand-period">.</span></span>
        </Link>
        <span className="header-divider" aria-hidden="true" />
        <span className="header-label">Invoicing workspace</span>
        <Link prefetch={false} href="/guide/" className="guide-link"><BookOpen size={17} /><span>Guide</span><ArrowUpRight size={13} className="guide-arrow" /></Link>
      </div>
    </header>
  );
}
