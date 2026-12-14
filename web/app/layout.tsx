import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QarshiKoo: payment recovery for B2B invoices",
  description: "A stateful payment-recovery agent: it ranks overdue invoices, drafts the next step, and holds every customer-facing action for human approval.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
