"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Mail, Phone, MapPin, Building2, FileText } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatMoney } from "@/lib/utils";
import { displayInvoiceStatus } from "@/lib/status";
import { useCurrency } from "@/components/currency";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  StatusBadge,
} from "@/components/ui";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";

type Detail = {
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    company: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
    notes: string | null;
    is_active: boolean;
    created_at: string;
  };
  invoices: {
    id: string;
    invoice_number: string;
    status: string;
    issue_date: string;
    due_date: string | null;
    total: string;
    amount_paid: string;
    due_date_status?: string;
  }[];
  payments: {
    id: string;
    invoice_number: string | null;
    amount: string;
    method: string;
    paid_at: string;
    status: string;
    reference: string | null;
  }[];
  stats: {
    total_invoiced: string;
    total_paid: string;
    outstanding: string;
    invoice_count: number;
  };
};

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const { symbol } = useCurrency();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<Detail>(`/api/customers/${params.id}`)
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-brand-600">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div>
        <Link href="/customers" className="link mb-4 inline-flex items-center gap-1 text-sm">
          <ArrowLeft className="h-4 w-4" /> Back to customers
        </Link>
        <Alert>{error || "Customer not found"}</Alert>
      </div>
    );
  }

  const { customer, invoices, payments, stats } = data;

  return (
    <div>
      <Link href="/customers" className="link mb-4 inline-flex items-center gap-1 text-sm">
        <ArrowLeft className="h-4 w-4" /> Back to customers
      </Link>

      <PageHeader
        title={customer.name}
        subtitle={customer.company || "Customer profile"}
        actions={
          <Link href={`/invoices/new?customer=${customer.id}`} className="link">
            <span className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
              Create invoice
            </span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Contact details</h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-slate-600">
              <Building2 className="h-4 w-4 text-slate-400" /> {customer.company || "—"}
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Mail className="h-4 w-4 text-slate-400" /> {customer.email || "—"}
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Phone className="h-4 w-4 text-slate-400" /> {customer.phone || "—"}
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <MapPin className="mt-0.5 h-4 w-4 text-slate-400" />
              <span>
                {[customer.address, customer.city, customer.country].filter(Boolean).join(", ") ||
                  "—"}
              </span>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4">
            <Badge tone={customer.is_active ? "green" : "slate"}>
              {customer.is_active ? "Active" : "Inactive"}
            </Badge>
            <span className="text-xs text-slate-400">
              Since {formatDate(customer.created_at)}
            </span>
          </div>
          {customer.notes && (
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              {customer.notes}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <Card className="p-5">
            <p className="text-sm text-slate-500">Total invoiced</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">
              {formatMoney(stats.total_invoiced, symbol)}
            </p>
            <p className="mt-1 text-xs text-slate-400">{stats.invoice_count} invoices</p>
          </Card>
          <Card className="p-5">
            <p className="text-sm text-slate-500">Total paid</p>
            <p className="mt-2 text-xl font-semibold text-emerald-600">
              {formatMoney(stats.total_paid, symbol)}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-sm text-slate-500">Outstanding balance</p>
            <p className="mt-2 text-xl font-semibold text-rose-600">
              {formatMoney(stats.outstanding, symbol)}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-sm text-slate-500">Payment history</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">{payments.length}</p>
            <p className="mt-1 text-xs text-slate-400">recorded payments</p>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Invoices</h2>
          <Link href="/invoices" className="link text-xs">
            All invoices
          </Link>
        </div>
        {invoices.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title="No invoices yet"
            description="Invoices for this customer will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5">Invoice</th>
                  <th className="px-5 py-2.5">Issued</th>
                  <th className="px-5 py-2.5">Due</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5 text-right">Balance</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="table-cell">
                      <Link href={`/invoices/${inv.id}`} className="font-medium text-brand-600 hover:underline">
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="table-cell text-slate-500">{formatDate(inv.issue_date)}</td>
                    <td className="table-cell text-slate-500">{formatDate(inv.due_date)}</td>
                    <td className="table-cell text-right">{formatMoney(inv.total, symbol)}</td>
                    <td className="table-cell text-right">
                      {formatMoney(Number(inv.total) - Number(inv.amount_paid), symbol)}
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={displayInvoiceStatus(inv)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Payment history</h2>
        </div>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" description="Payments recorded for this customer will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Invoice</th>
                  <th className="px-5 py-2.5">Method</th>
                  <th className="px-5 py-2.5">Reference</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="table-cell text-slate-500">{formatDate(p.paid_at)}</td>
                    <td className="table-cell text-slate-700">{p.invoice_number || "—"}</td>
                    <td className="table-cell text-slate-500">
                      {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                    </td>
                    <td className="table-cell text-slate-500">{p.reference || "—"}</td>
                    <td className="table-cell">
                      <Badge tone={p.status === "refunded" ? "red" : "green"}>{p.status}</Badge>
                    </td>
                    <td className={`table-cell text-right font-medium ${p.status === "refunded" ? "text-rose-500 line-through" : "text-slate-900"}`}>
                      {formatMoney(p.amount, symbol)}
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
