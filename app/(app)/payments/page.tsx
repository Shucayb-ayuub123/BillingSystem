"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search, Download, RotateCcw, CreditCard } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatMoney } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";
import { can } from "@/lib/rbac";
import { useCurrency } from "@/components/currency";
import { downloadReceiptPdf } from "@/lib/pdf";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
} from "@/components/ui";

type Payment = {
  id: string;
  invoice_id: string | null;
  invoice_number: string | null;
  customer_name: string | null;
  customer_id: string | null;
  amount: string;
  method: string;
  reference: string | null;
  notes: string | null;
  status: string;
  paid_at: string;
  created_by_name: string | null;
};

type InvoiceOption = {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  balance: string;
  display_status: string;
};

type Settings = { currency_symbol: string; payment_methods: string[] };

export default function PaymentsPage() {
  const { symbol, role } = useCurrency();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    invoice_id: "",
    amount: "",
    method: "cash",
    reference: "",
    notes: "",
    send_receipt: true,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (methodFilter) qs.set("method", methodFilter);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const [p, inv, s] = await Promise.all([
        api<{ payments: Payment[] }>(`/api/payments?${qs.toString()}`),
        api<{ invoices: InvoiceOption[] }>("/api/invoices?limit=500"),
        api<{ settings: Settings }>("/api/settings"),
      ]);
      setPayments(p.payments);
      setInvoices(
        inv.invoices.filter(
          (i) =>
            Number(i.balance) > 0.009 &&
            !["cancelled", "paid", "draft"].includes(i.display_status)
        )
      );
      setSettings(s.settings);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, methodFilter, from, to]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === form.invoice_id),
    [invoices, form.invoice_id]
  );

  const totals = payments.reduce(
    (acc, p) => {
      if (p.status === "completed") acc.completed += Number(p.amount);
      else acc.refunded += Number(p.amount);
      return acc;
    },
    { completed: 0, refunded: 0 }
  );

  function openCreate() {
    const first = invoices[0];
    setForm({
      invoice_id: first?.id ?? "",
      amount: first ? Number(first.balance).toFixed(2) : "",
      method: settings?.payment_methods?.[0] ?? "cash",
      reference: "",
      notes: "",
      send_receipt: true,
    });
    setFormError("");
    setOpen(true);
  }

  function onSelectInvoice(id: string) {
    const inv = invoices.find((i) => i.id === id);
    setForm((f) => ({
      ...f,
      invoice_id: id,
      amount: inv ? Number(inv.balance).toFixed(2) : f.amount,
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      await api("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
        }),
      });
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function refund(p: Payment) {
    if (!confirm("Refund this payment? The invoice balance will be updated.")) return;
    try {
      await api(`/api/payments/${p.id}/refund`, { method: "POST" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function downloadReceipt(p: Payment) {
    if (!p.invoice_id || !settings) return;
    try {
      const d = await api<{
        invoice: {
          invoice_number: string;
          total: string;
          amount_paid: string;
          customer_name: string | null;
          customer_company: string | null;
          customer_email: string | null;
          customer_address: string | null;
          customer_city: string | null;
          customer_country: string | null;
        };
      }>(`/api/invoices/${p.invoice_id}`);
      await downloadReceiptPdf(
        p,
        { ...d.invoice, customer_name: p.customer_name ?? d.invoice.customer_name },
        {
          company_name: "Billing System",
          currency_symbol: settings.currency_symbol,
        }
      );
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="Record and track customer payments."
        actions={
          can(role, "payments:create") && (
            <Button onClick={openCreate} disabled={invoices.length === 0}>
              <Plus className="h-4 w-4" /> Record Payment
            </Button>
          )
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search customer, invoice or reference…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
            <option value="">All methods</option>
            {["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"].map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m] ?? m}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
          <span>{payments.length} payments</span>
          <span>
            Received: <strong className="text-emerald-600">{formatMoney(totals.completed, symbol)}</strong>
          </span>
          <span>
            Refunded: <strong className="text-rose-600">{formatMoney(totals.refunded, symbol)}</strong>
          </span>
        </div>

        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-10 w-10" />}
            title="No payments recorded"
            description="Payments recorded against invoices will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm text-slate-500">{formatDate(p.paid_at)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{p.customer_name ?? "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{p.invoice_number ?? "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{p.reference || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={p.status === "refunded" ? "red" : "green"}>{p.status}</Badge>
                    </td>
                    <td className={`px-4 py-3 text-right text-sm font-medium ${p.status === "refunded" ? "text-rose-500 line-through" : "text-slate-900"}`}>
                      {formatMoney(p.amount, symbol)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Download receipt"
                          onClick={() => downloadReceipt(p)}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        {can(role, "payments:update") && p.status !== "refunded" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Refund"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => refund(p)}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record payment"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="record-payment-form" type="submit" loading={saving}>
              Record payment
            </Button>
          </>
        }
      >
        <form id="record-payment-form" onSubmit={save} className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <Field label="Invoice *">
            <Select
              value={form.invoice_id}
              onChange={(e) => onSelectInvoice(e.target.value)}
              required
            >
              <option value="">Select an unpaid invoice…</option>
              {invoices.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.invoice_number} — {i.customer_name ?? "Customer"} ({formatMoney(i.balance, symbol)})
                </option>
              ))}
            </Select>
          </Field>
          {selectedInvoice && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Outstanding balance</span>
                <span className="font-semibold text-rose-600">
                  {formatMoney(selectedInvoice.balance, symbol)}
                </span>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Amount *">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                required
              />
            </Field>
            <Field label="Payment method">
              <Select
                value={form.method}
                onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
              >
                {(settings?.payment_methods ?? ["cash", "bank_transfer", "mobile_money"]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m] ?? m}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Reference / transaction ID">
            <Input
              value={form.reference}
              onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
              placeholder="Optional"
            />
          </Field>
          <Field label="Notes">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={form.send_receipt}
              onChange={(e) => setForm((f) => ({ ...f, send_receipt: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Email payment confirmation to customer
          </label>
        </form>
      </Modal>
    </div>
  );
}
