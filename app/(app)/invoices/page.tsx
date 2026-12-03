"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, Search, FileText, Eye, Bell } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatMoney } from "@/lib/utils";
import { can } from "@/lib/rbac";
import { useCurrency } from "@/components/currency";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from "@/components/ui";

type Invoice = {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  issue_date: string;
  due_date: string | null;
  total: string;
  amount_paid: string;
  balance: string;
  status: string;
  display_status: string;
};

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "pending", label: "Pending" },
  { value: "partially_paid", label: "Partially Paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

export default function InvoicesPage() {
  const { symbol, role } = useCurrency();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reminding, setReminding] = useState(false);

  async function remindOverdue() {
    setReminding(true);
    try {
      const res = await api<{
        total: number;
        sent: number;
        skipped: number;
        staffNotified: number;
      }>("/api/notifications/overdue", { method: "POST" });
      alert(
        `Overdue invoices: ${res.total}. Customer emails sent: ${res.sent}, skipped: ${res.skipped}. Staff notified: ${res.staffNotified}.`
      );
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setReminding(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (status) qs.set("status", status);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await api<{ invoices: Invoice[] }>(`/api/invoices?${qs.toString()}`);
      setInvoices(res.invoices);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, status, from, to]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const totals = invoices.reduce(
    (acc, inv) => {
      if (inv.display_status !== "cancelled") {
        acc.total += Number(inv.total);
        acc.balance += Number(inv.balance);
      }
      return acc;
    },
    { total: 0, balance: 0 }
  );

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle="Create, track and manage all invoices."
        actions={
          <>
            {can(role, "invoices:update") && (
              <Button variant="secondary" loading={reminding} onClick={remindOverdue}>
                <Bell className="h-4 w-4" /> Remind overdue
              </Button>
            )}
            {can(role, "invoices:create") && (
              <Link href="/invoices/new">
                <Button>
                  <Plus className="h-4 w-4" /> New Invoice
                </Button>
              </Link>
            )}
          </>
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search invoice number or customer…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
          <span>{invoices.length} invoices</span>
          <span>
            Invoiced: <strong className="text-slate-700">{formatMoney(totals.total, symbol)}</strong>
          </span>
          <span>
            Outstanding: <strong className="text-rose-600">{formatMoney(totals.balance, symbol)}</strong>
          </span>
        </div>

        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title="No invoices found"
            description="Create an invoice to start billing your customers."
            action={
              can(role, "invoices:create") && (
                <Link href="/invoices/new">
                  <Button>
                    <Plus className="h-4 w-4" /> New Invoice
                  </Button>
                </Link>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/invoices/${inv.id}`} className="font-medium text-brand-600 hover:underline">
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{inv.customer_name ?? "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{formatDate(inv.issue_date)}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{formatDate(inv.due_date)}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-slate-900">
                      {formatMoney(inv.total, symbol)}
                    </td>
                    <td className="px-4 py-3 text-right text-sm">
                      <span className={Number(inv.balance) > 0 ? "text-rose-600" : "text-slate-400"}>
                        {formatMoney(inv.balance, symbol)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.display_status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/invoices/${inv.id}`}>
                        <Button variant="ghost" size="sm">
                          <Eye className="h-4 w-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
