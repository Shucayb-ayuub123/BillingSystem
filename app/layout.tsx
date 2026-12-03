import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Billing System",
  description: "Manage customers, invoices, payments, expenses and reports.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
