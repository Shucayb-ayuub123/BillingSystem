"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Printer,
  Send,
  Bell,
  Pencil,
  Ban,
  CreditCard,
  RotateCcw,
  FileText,
} from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { displayInvoiceStatus, PAYMENT_METHOD_LABELS } from "@/lib/status";
import { can } from "@/lib/rbac";
import { useCurrency } from "@/components/currency";
import { downloadInvoicePdf, downloadReceiptPdf } from "@/lib/pdf";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Spinner,
  StatusBadge,
  Textarea,
} from "@/components/ui";

type Invoice = {
  id: string;
  invoice_number: string;
  status: string;
  display_status: string;
  issue_date: string;
  due_date: string | null;
  subtotal: string;
  discount_type: string;
  discount_value: string;
  discount_amount: string;
  tax_amount: string;
  total: string;
  amount_paid: string;
  balance: string;
  notes: string | null;
  terms: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  customer_company: string | null;
  customer_address: string | null;
  customer_city: string | null;
  customer_country: string | null;
};

type Item = {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
  line_total: string;
};

type Payment = {
  id: string;
  amount: string;
  method: string;
  reference: string | null;
  notes: string | null;
  status: string;
  paid_at: string;
  created_by_name: string | null;
};

type Settings = {
  company_name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_id: string | null;
  currency_symbol: string;
  payment_methods: string[];
};

type Detail = { invoice: Invoice; items: Item[]; payments: Payment[] };

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const { symbol, role } = useCurrency();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: "",
    method: "cash",
    reference: "",
    notes: "",
    send_receipt: true,
  });
  const [payError, setPayError] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([
        api<Detail>(`/api/invoices/${params.id}`),
        api<{ settings: Settings }>("/api/settings"),
      ]);
      setDetail(d);
      setSettings(s.settings);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const invoice = detail?.invoice;
  const items = detail?.items ?? [];
  const payments = detail?.payments ?? [];
  const balance = useMemo(
    () => Number(invoice?.balance ?? 0),
    [invoice?.balance]
  );

  function openPayment() {
    setPayForm({
      amount: String(Number(invoice?.balance ?? 0).toFixed(2)),
      method: settings?.payment_methods?.[0] ?? "cash",
      reference: "",
      notes: "",
      send_receipt: true,
    });
    setPayError("");
    setPayOpen(true);
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    setSavingPay(true);
    setPayError("");
    try {
      await api("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          invoice_id: invoice?.id,
          amount: Number(payForm.amount),
          method: payForm.method,
          reference: payForm.reference,
          notes: payForm.notes,
          send_receipt: payForm.send_receipt,
        }),
      });
      setPayOpen(false);
      await load();
    } catch (err) {
      setPayError(errorMessage(err));
    } finally {
      setSavingPay(false);
    }
  }

  async function action(kind: "send" | "remind" | "cancel") {
    if (!invoice) return;
    if (kind === "cancel" && !confirm("Cancel this invoice? This cannot be undone.")) return;
    setBusy(kind);
    try {
      if (kind === "cancel") {
        await api(`/api/invoices/${invoice.id}`, { method: "DELETE" });
      } else {
        const res = await api<{ ok: boolean; skipped?: boolean; error?: string }>(
          `/api/invoices/${invoice.id}/${kind}`,
          { method: "POST" }
        );
        if (res.skipped) {
          alert("Email not sent: RESEND_API_KEY is not configured. The action was recorded.");
        } else if (res.error) {
          alert(`Email error: ${res.error}`);
        } else {
          alert(kind === "send" ? "Invoice email sent." : "Reminder sent.");
        }
      }
      await load();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function refund(payment: Payment) {
    if (!confirm("Refund this payment? The invoice balance will be updated.")) return;
    try {
      await api(`/api/payments/${payment.id}/refund`, { method: "POST" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  function downloadPdf() {
    if (!invoice || !settings) return;
    downloadInvoicePdf(
      {
        ...invoice,
        notes: invoice.notes,
        terms: invoice.terms,
      },
      items,
      settings
    );
  }

  function downloadReceipt(payment: Payment) {
    if (!invoice || !settings) return;
    downloadReceiptPdf(payment, invoice, settings);
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-brand-600">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (error || !invoice) {
    return (
      <div>
        <Link href="/invoices" className="link mb-4 inline-flex items-center gap-1 text-sm">
          <ArrowLeft className="h-4 w-4" /> Back to invoices
        </Link>
        <Alert>{error || "Invoice not found"}</Alert>
      </div>
    );
  }

  const status = displayInvoiceStatus(invoice);
  const isCancelled = invoice.status === "cancelled";

  return (
    <div>
      <Link href="/invoices" className="link mb-4 inline-flex items-center gap-1 text-sm no-print">
        <ArrowLeft className="h-4 w-4" /> Back to invoices
      </Link>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{invoice.invoice_number}</h1>
          <StatusBadge status={status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={downloadPdf}>
            <Download className="h-4 w-4" /> PDF
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          {can(role, "invoices:update") && !isCancelled && (
            <>
              <Button variant="secondary" loading={busy === "send"} onClick={() => action("send")}>
                <Send className="h-4 w-4" /> Send
              </Button>
              {balance > 0 && (
                <Button variant="secondary" loading={busy === "remind"} onClick={() => action("remind")}>
                  <Bell className="h-4 w-4" /> Remind
                </Button>
              )}
              <Link href={`/invoices/${invoice.id}/edit`}>
                <Button variant="secondary">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              </Link>
            </>
          )}
          {can(role, "payments:create") && !isCancelled && balance > 0 && (
            <Button onClick={openPayment}>
              <CreditCard className="h-4 w-4" /> Record Payment
            </Button>
          )}
          {can(role, "invoices:delete") && !isCancelled && (
            <Button variant="danger" loading={busy === "cancel"} onClick={() => action("cancel")}>
              <Ban className="h-4 w-4" /> Cancel
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2 print-area">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row">
            <div>
              <p className="text-lg font-bold text-slate-900">{settings?.company_name}</p>
              <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                {settings?.address && <p>{settings.address}</p>}
                {(settings?.phone || settings?.email) && (
                  <p>{[settings?.phone, settings?.email].filter(Boolean).join(" · ")}</p>
                )}
                {settings?.website && <p>{settings.website}</p>}
                {settings?.tax_id && <p>Tax ID: {settings.tax_id}</p>}
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs uppercase tracking-wide text-slate-400">Invoice</p>
              <p className="text-base font-semibold text-slate-900">{invoice.invoice_number}</p>
              <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                <p>Issued: {formatDate(invoice.issue_date)}</p>
                <p>Due: {formatDate(invoice.due_date)}</p>
                <p className="capitalize">Status: {status.replace("_", " ")}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 py-5 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Billed to
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {invoice.customer_name ?? "—"}
              </p>
              <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                {invoice.customer_company && <p>{invoice.customer_company}</p>}
                {invoice.customer_email && <p>{invoice.customer_email}</p>}
                {invoice.customer_phone && <p>{invoice.customer_phone}</p>}
                {invoice.customer_address && <p>{invoice.customer_address}</p>}
                {(invoice.customer_city || invoice.customer_country) && (
                  <p>{[invoice.customer_city, invoice.customer_country].filter(Boolean).join(", ")}</p>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto py-4">
            <table className="w-full min-w-[500px]">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2">Description</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Tax</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 text-sm text-slate-800">{it.description}</td>
                    <td className="py-2.5 text-center text-sm text-slate-600">{Number(it.quantity)}</td>
                    <td className="py-2.5 text-right text-sm text-slate-600">
                      {formatMoney(it.unit_price, symbol)}
                    </td>
                    <td className="py-2.5 text-right text-sm text-slate-600">{Number(it.tax_rate)}%</td>
                    <td className="py-2.5 text-right text-sm font-medium text-slate-900">
                      {formatMoney(it.line_total, symbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:justify-between">
            <div className="max-w-xs space-y-3 text-xs text-slate-500">
              {invoice.notes && (
                <div>
                  <p className="font-semibold text-slate-600">Notes</p>
                  <p className="whitespace-pre-line">{invoice.notes}</p>
                </div>
              )}
              {invoice.terms && (
                <div>
                  <p className="font-semibold text-slate-600">Terms</p>
                  <p className="whitespace-pre-line">{invoice.terms}</p>
                </div>
              )}
            </div>
            <div className="w-full max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="text-slate-800">{formatMoney(invoice.subtotal, symbol)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>
                  Discount
                  {invoice.discount_type === "percent" ? ` (${Number(invoice.discount_value)}%)` : ""}
                </span>
                <span className="text-rose-600">-{formatMoney(invoice.discount_amount, symbol)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax</span>
                <span className="text-slate-800">{formatMoney(invoice.tax_amount, symbol)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-semibold text-slate-900">
                <span>Total</span>
                <span>{formatMoney(invoice.total, symbol)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Amount paid</span>
                <span className="text-emerald-600">{formatMoney(invoice.amount_paid, symbol)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-rose-600">
                <span>Balance due</span>
                <span>{formatMoney(balance, symbol)}</span>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4 no-print">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Payment summary</h3>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Total</span>
                <span className="font-medium text-slate-900">{formatMoney(invoice.total, symbol)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paid</span>
                <span className="font-medium text-emerald-600">{formatMoney(invoice.amount_paid, symbol)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="text-slate-500">Balance</span>
                <span className="font-semibold text-rose-600">{formatMoney(balance, symbol)}</span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Details</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Customer</dt>
                <dd className="text-right">
                  {invoice.customer_id ? (
                    <Link href={`/customers/${invoice.customer_id}`} className="link">
                      {invoice.customer_name}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Issue date</dt>
                <dd className="text-slate-800">{formatDate(invoice.issue_date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Due date</dt>
                <dd className="text-slate-800">{formatDate(invoice.due_date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd><StatusBadge status={status} /></dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      <Card className="mt-4 no-print">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Payment history</h2>
          <span className="text-xs text-slate-400">{payments.length} payments</span>
        </div>
        {payments.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title="No payments recorded"
            description="Record a payment to update this invoice's balance."
            action={
              can(role, "payments:create") && !isCancelled && balance > 0 ? (
                <Button onClick={openPayment}>
                  <CreditCard className="h-4 w-4" /> Record Payment
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Method</th>
                  <th className="px-5 py-2.5">Reference</th>
                  <th className="px-5 py-2.5">Recorded by</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="table-cell text-slate-500">{formatDateTime(p.paid_at)}</td>
                    <td className="table-cell text-slate-600">
                      {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                    </td>
                    <td className="table-cell text-slate-500">{p.reference || "—"}</td>
                    <td className="table-cell text-slate-500">{p.created_by_name || "—"}</td>
                    <td className="table-cell">
                      <Badge tone={p.status === "refunded" ? "red" : "green"}>{p.status}</Badge>
                    </td>
                    <td className={`table-cell text-right font-medium ${p.status === "refunded" ? "text-rose-500 line-through" : "text-slate-900"}`}>
                      {formatMoney(p.amount, symbol)}
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" title="Receipt PDF" onClick={() => downloadReceipt(p)}>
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
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Record payment for ${invoice.invoice_number}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button form="payment-form" type="submit" loading={savingPay}>
              Record payment
            </Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={recordPayment} className="space-y-4">
          {payError && <Alert>{payError}</Alert>}
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Outstanding balance</span>
              <span className="font-semibold text-rose-600">{formatMoney(balance, symbol)}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Amount *">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                max={balance}
                value={payForm.amount}
                onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                required
              />
            </Field>
            <Field label="Payment method">
              <Select
                value={payForm.method}
                onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))}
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
              value={payForm.reference}
              onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))}
              placeholder="Optional"
            />
          </Field>
          <Field label="Notes">
            <Textarea
              value={payForm.notes}
              onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={payForm.send_receipt}
              onChange={(e) => setPayForm((f) => ({ ...f, send_receipt: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Email payment confirmation to customer
          </label>
        </form>
      </Modal>
    </div>
  );
}
