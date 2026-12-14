import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "./globals.css";
import { SiteHeader } from "../components/brand";

export const metadata: Metadata = {
  title: { default: "Billora | Invoice Generator", template: "%s | Billora" },
  description: "Create, calculate, and export a demonstration invoice in your browser.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
