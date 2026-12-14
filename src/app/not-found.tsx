import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <main id="main" className="guide-width not-found">
      <span className="section-icon"><FileQuestion size={21} /></span>
      <h1>Page not found</h1>
      <p>Check the address or return to your invoice workspace.</p>
      <Link className="button button-primary" href="/"><ArrowLeft size={16} /> Back to workspace</Link>
    </main>
  );
}
