"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DollarSign,
  FileText,
  Clock,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Users,
  ArrowRight,
  Plus,
} from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatMoney, formatDateTime, formatDate } from "@/lib/utils";
import { useCurrency } from "@/components/currency";
import RevenueChart from "@/components/revenue-chart";
import { Button, Card, EmptyState, PageHeader, Spinner, StatusBadge } from "@/components/ui";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";

type DashboardData = {
  stats: Record<string, string | number>;
  monthlyRevenue: { month: string; revenue: string; expenses: string }[];
  invoiceStatus: { status: string; count: number }[];
  recentPayments: {
    id: string;
    amount: string;
    method: string;
    paid_at: string;
    status: string;
    invoice_number: string | null;
    customer_name: string | null;
  }[];
  topCustomers: { id: string; name: string; paid: string; invoice_count: number }[];
};

function StatCard({
  label,
  value,
  icon,
  tone,
  sub,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone: string;
  sub?: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone}`}>{icon}</div>
      </div>
      {sub && <div className="mt-3 text-xs text-slate-500">{sub}</div>}
    </Card>
  );
}

const STATUS_TONE: Record<string, string> = {
  paid: "bg-emerald-500",
  pending: "bg-amber-500",
  partially_paid: "bg-blue-500",
  overdue: "bg-rose-500",
  draft: "bg-slate-400",
  cancelled: "bg-slate-300",
};

export default function DashboardPage() {
  const { symbol } = useCurrency();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<DashboardData>("/api/dashboard")
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-brand-600">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">
        {error || "Unable to load dashboard."}
      </div>
    );
  }

  const s = data.stats;
  const revenue = Number(s.total_revenue ?? 0);
  const outstanding = Number(s.outstanding ?? 0);
  const totalInvoices = Number(s.total_invoices ?? 0);
  const paid = Number(s.paid_invoices ?? 0);
  const unpaid = Number(s.unpaid_invoices ?? 0);
  const overdue = Number(s.overdue_invoices ?? 0);
  const expenses = Number(s.total_expenses ?? 0);
  const net = revenue - expenses;
  const monthRevenue = Number(s.revenue_this_month ?? 0);
  const monthExpenses = Number(s.expenses_this_month ?? 0);
  const totalStatus = data.invoiceStatus.reduce((sum, r) => sum + Number(r.count), 0) || 1;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="A snapshot of your billing performance."
        actions={
          <Link href="/invoices/new">
            <Button>
              <Plus className="h-4 w-4" /> New Invoice
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Revenue"
          value={formatMoney(revenue, symbol)}
          icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
          tone="bg-emerald-50"
          sub={
            <span className="flex items-center gap-1 text-emerald-600">
              <TrendingUp className="h-3.5 w-3.5" />
              {formatMoney(monthRevenue, symbol)} this month
            </span>
          }
        />
        <StatCard
          label="Outstanding Balance"
          value={formatMoney(outstanding, symbol)}
          icon={<Clock className="h-5 w-5 text-amber-600" />}
          tone="bg-amber-50"
          sub={`${unpaid} unpaid · ${overdue} overdue`}
        />
        <StatCard
          label="Total Invoices"
          value={String(totalInvoices)}
          icon={<FileText className="h-5 w-5 text-brand-600" />}
          tone="bg-brand-50"
          sub={`${paid} paid · ${totalInvoices - paid} open`}
        />
        <StatCard
          label="Overdue Invoices"
          value={String(overdue)}
          icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
          tone="bg-rose-50"
          sub={<span className="text-rose-600">Follow up required</span>}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Revenue overview</h2>
              <p className="text-xs text-slate-500">Last 12 months of revenue vs expenses</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">{formatMoney(monthRevenue, symbol)}</p>
              <p className={`text-xs ${monthRevenue - monthExpenses >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                This month net {formatMoney(monthRevenue - monthExpenses, symbol)}
              </p>
            </div>
          </div>
          <RevenueChart data={data.monthlyRevenue} symbol={symbol} />
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900">Invoice status</h2>
          <p className="text-xs text-slate-500">Distribution of all invoices</p>
          <div className="mt-5 space-y-3">
            {data.invoiceStatus.length === 0 && (
              <p className="text-sm text-slate-400">No invoices yet.</p>
            )}
            {data.invoiceStatus.map((row) => {
              const pct = Math.round((Number(row.count) / totalStatus) * 100);
              return (
                <div key={row.status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium capitalize text-slate-600">
                      {row.status.replace("_", " ")}
                    </span>
                    <span className="text-slate-500">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${STATUS_TONE[row.status] ?? "bg-slate-400"}`}
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div>
              <p className="text-xs text-slate-500">Expenses</p>
              <p className="text-sm font-semibold text-slate-900">{formatMoney(expenses, symbol)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Net profit</p>
              <p className={`flex items-center gap-1 text-sm font-semibold ${net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                {net >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                {formatMoney(net, symbol)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="text-base font-semibold text-slate-900">Recent transactions</h2>
            <Link href="/payments" className="link flex items-center gap-1 text-xs">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recentPayments.length === 0 ? (
            <EmptyState title="No payments recorded" description="Payments will appear here as they are recorded." />
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-2.5">Customer</th>
                    <th className="px-5 py-2.5">Invoice</th>
                    <th className="px-5 py-2.5">Method</th>
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="table-cell font-medium text-slate-800">{p.customer_name ?? "—"}</td>
                      <td className="table-cell text-slate-500">{p.invoice_number ?? "—"}</td>
                      <td className="table-cell text-slate-500">
                        {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                      </td>
                      <td className="table-cell text-slate-500">{formatDate(p.paid_at)}</td>
                      <td className={`table-cell text-right font-semibold ${p.status === "refunded" ? "text-rose-500 line-through" : "text-slate-900"}`}>
                        {formatMoney(p.amount, symbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Top customers</h2>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          {data.topCustomers.length === 0 ? (
            <p className="text-sm text-slate-400">No customers yet.</p>
          ) : (
            <div className="space-y-3">
              {data.topCustomers.map((c, i) => (
                <Link
                  key={c.id}
                  href={`/customers/${c.id}`}
                  className="flex items-center gap-3 rounded-lg p-2 hover:bg-slate-50"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.invoice_count} invoices</p>
                  </div>
                  <span className="text-sm font-semibold text-slate-900">
                    {formatMoney(c.paid, symbol)}
                  </span>
                </Link>
              ))}
            </div>
          )}
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Customers</span>
              <span className="font-semibold text-slate-900">{s.customer_count ?? 0}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-slate-500">Active products</span>
              <span className="font-semibold text-slate-900">{s.product_count ?? 0}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 rounded-lg bg-slate-100/60 px-4 py-3 text-xs text-slate-500">
        Last updated {formatDateTime(new Date())}. Figures are based on completed payments and
        non-cancelled invoices.
      </div>
    </div>
  );
}
