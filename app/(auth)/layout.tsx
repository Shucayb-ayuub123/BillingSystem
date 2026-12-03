import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-slate-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, #4f46e5 0, transparent 45%), radial-gradient(circle at 80% 70%, #0ea5e9 0, transparent 45%)",
          }}
        />
        <div className="relative">
          <Link href="/" className="flex items-center gap-2 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-sm font-bold">
              BS
            </span>
            <span className="text-lg font-semibold">Billing System</span>
          </Link>
        </div>
        <div className="relative max-w-md text-white">
          <h1 className="text-3xl font-semibold leading-tight">
            Everything you need to run your billing, in one place.
          </h1>
          <p className="mt-4 text-sm text-white/70">
            Manage customers, invoices, payments, expenses and financial reports with a
            modern, role-based billing platform.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-white/80">
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">✓</span>
              Invoicing with PDF exports
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">✓</span>
              Partial payments & receipts
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">✓</span>
              Revenue, expense & profit reports
            </li>
          </ul>
        </div>
        <p className="relative text-xs text-white/50">
          © {new Date().getFullYear()} Billing System. All rights reserved.
        </p>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
