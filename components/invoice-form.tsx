"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { api, errorMessage } from "@/lib/client";
import { addDaysISO, formatMoney, round2, todayISO } from "@/lib/utils";
import { useCurrency } from "@/components/currency";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";

type Customer = { id: string; name: string; company: string | null };
type Product = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  tax_rate: string;
  kind: string;
};

type LineItem = {
  key: string;
  product_id: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
};

let keyCounter = 0;
const newKey = () => `line-${++keyCounter}-${Date.now()}`;

function blankLine(taxRate = "0"): LineItem {
  return {
    key: newKey(),
    product_id: "",
    description: "",
    quantity: "1",
    unit_price: "0",
    tax_rate: taxRate,
  };
}

export default function InvoiceForm({
  invoiceId,
  preselectedCustomer,
}: {
  invoiceId?: string;
  preselectedCustomer?: string;
}) {
  const router = useRouter();
  const { symbol } = useCurrency();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const [customerId, setCustomerId] = useState(preselectedCustomer ?? "");
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(addDaysISO(30));
  const [status, setStatus] = useState("draft");
  const [discountType, setDiscountType] = useState("fixed");
  const [discountValue, setDiscountValue] = useState("0");
  const [notes, setNotes] = useState("Thank you for your business.");
  const [terms, setTerms] = useState("Payment is due by the date shown above.");
  const [items, setItems] = useState<LineItem[]>([blankLine()]);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const [invoiceStatus, setInvoiceStatus] = useState<string | null>(null);
  const [defaultTax, setDefaultTax] = useState("0");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [c, p, s] = await Promise.all([
          api<{ customers: Customer[] }>("/api/customers"),
          api<{ products: Product[] }>("/api/products?active=true"),
          api<{
            settings: { default_tax_rate: string | number; overdue_days: number };
          }>("/api/settings"),
        ]);
        if (!active) return;
        setCustomers(c.customers);
        setProducts(p.products);
        const tax = String(s.settings.default_tax_rate ?? 0);
        setDefaultTax(tax);
        if (!invoiceId) {
          setDueDate(addDaysISO(s.settings.overdue_days || 30));
          setItems([blankLine(tax)]);
        }

        if (invoiceId) {
          const detail = await api<{
            invoice: {
              invoice_number: string;
              customer_id: string | null;
              issue_date: string;
              due_date: string | null;
              status: string;
              discount_type: string;
              discount_value: string;
              notes: string | null;
              terms: string | null;
            };
            items: {
              product_id: string | null;
              description: string;
              quantity: string;
              unit_price: string;
              tax_rate: string;
            }[];
          }>(`/api/invoices/${invoiceId}`);
          if (!active) return;
          const inv = detail.invoice;
          setInvoiceNumber(inv.invoice_number);
          setInvoiceStatus(inv.status);
          setCustomerId(inv.customer_id ?? "");
          setIssueDate(inv.issue_date.slice(0, 10));
          setDueDate(inv.due_date ? inv.due_date.slice(0, 10) : addDaysISO(30));
          setStatus(["draft", "pending"].includes(inv.status) ? inv.status : "pending");
          setDiscountType(inv.discount_type);
          setDiscountValue(String(inv.discount_value));
          setNotes(inv.notes ?? "");
          setTerms(inv.terms ?? "");
          setItems(
            detail.items.length
              ? detail.items.map((it) => ({
                  key: newKey(),
                  product_id: it.product_id ?? "",
                  description: it.description,
                  quantity: String(it.quantity),
                  unit_price: String(it.unit_price),
                  tax_rate: String(it.tax_rate),
                }))
              : [blankLine()]
          );
        }
      } catch (e) {
        setLoadError(errorMessage(e));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const it of items) {
      const qty = Number(it.quantity) || 0;
      const price = Number(it.unit_price) || 0;
      const rate = Number(it.tax_rate) || 0;
      const line = qty * price;
      subtotal += line;
      tax += line * (rate / 100);
    }
    subtotal = round2(subtotal);
    tax = round2(tax);
    const rawDiscount =
      discountType === "percent"
        ? round2((subtotal * (Number(discountValue) || 0)) / 100)
        : round2(Number(discountValue) || 0);
    const discount = Math.min(Math.max(rawDiscount, 0), subtotal);
    const total = round2(Math.max(0, subtotal - discount + tax));
    return { subtotal, tax, discount, total };
  }, [items, discountType, discountValue]);

  function updateLine(key: string, patch: Partial<LineItem>) {
    setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function onProductSelect(key: string, productId: string) {
    const product = products.find((p) => p.id === productId);
    if (!product) {
      updateLine(key, { product_id: "" });
      return;
    }
    updateLine(key, {
      product_id: productId,
      description: product.name,
      unit_price: product.price,
      tax_rate: product.tax_rate,
    });
  }

  function addRow() {
    setItems((rows) => [...rows, blankLine(defaultTax)]);
  }
  function removeRow(key: string) {
    setItems((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== key) : rows));
  }

  async function onSubmit(e: React.FormEvent, overrideStatus?: string) {
    e.preventDefault();
    setError("");
    if (!customerId) {
      setError("Please select a customer.");
      return;
    }
    if (items.every((i) => !i.description.trim())) {
      setError("Please add at least one line item.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        customer_id: customerId,
        issue_date: issueDate,
        due_date: dueDate || null,
        status: overrideStatus ?? status,
        discount_type: discountType,
        discount_value: Number(discountValue) || 0,
        notes,
        terms,
        items: items
          .filter((i) => i.description.trim())
          .map((i) => ({
            product_id: i.product_id || null,
            description: i.description,
            quantity: Number(i.quantity) || 0,
            unit_price: Number(i.unit_price) || 0,
            tax_rate: Number(i.tax_rate) || 0,
          })),
      };
      if (invoiceId) {
        await api(`/api/invoices/${invoiceId}`, { method: "PUT", body: JSON.stringify(payload) });
        router.push(`/invoices/${invoiceId}`);
      } else {
        const res = await api<{ invoice: { id: string } }>("/api/invoices", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.push(`/invoices/${res.invoice.id}`);
      }
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-brand-600">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (loadError) {
    return <Alert>{loadError}</Alert>;
  }

  return (
    <form onSubmit={(e) => onSubmit(e)}>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <Link
            href={invoiceId ? `/invoices/${invoiceId}` : "/invoices"}
            className="link mb-2 inline-flex items-center gap-1 text-sm"
          >
            <ArrowLeft className="h-4 w-4" /> Back to invoices
          </Link>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {invoiceId ? `Edit ${invoiceNumber ?? "invoice"}` : "New invoice"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            loading={saving}
            onClick={(e) => onSubmit(e, "draft")}
          >
            Save as draft
          </Button>
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" /> {invoiceId ? "Save" : "Save & continue"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {invoiceStatus && ["paid", "partially_paid", "overdue"].includes(invoiceStatus) && (
        <div className="mb-4">
          <Alert tone="amber">
            This invoice already has payments. Status is recalculated automatically after saving.
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Customer *">
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.company ? ` — ${c.company}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="draft">Draft</option>
                <option value="pending">Pending</option>
              </Select>
            </Field>
            <Field label="Issue date">
              <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </Field>
            <Field label="Due date">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Summary</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Subtotal</dt>
              <dd className="font-medium text-slate-900">{formatMoney(totals.subtotal, symbol)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Tax</dt>
              <dd className="font-medium text-slate-900">{formatMoney(totals.tax, symbol)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Discount</dt>
              <dd className="font-medium text-rose-600">-{formatMoney(totals.discount, symbol)}</dd>
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base">
              <dt className="font-semibold text-slate-900">Total</dt>
              <dd className="font-semibold text-slate-900">{formatMoney(totals.total, symbol)}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Line items</h3>
          <Button type="button" variant="secondary" size="sm" onClick={addRow}>
            <Plus className="h-4 w-4" /> Add item
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-2.5 w-56">Item</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 w-20">Qty</th>
                <th className="px-4 py-2.5 w-32">Unit price</th>
                <th className="px-4 py-2.5 w-24">Tax %</th>
                <th className="px-4 py-2.5 w-28 text-right">Line total</th>
                <th className="px-2 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((line) => {
                const lineTotal =
                  (Number(line.quantity) || 0) * (Number(line.unit_price) || 0);
                return (
                  <tr key={line.key} className="align-top">
                    <td className="px-4 py-2">
                      <Select
                        value={line.product_id}
                        onChange={(e) => onProductSelect(line.key, e.target.value)}
                      >
                        <option value="">Custom item</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        placeholder="Description"
                        value={line.description}
                        onChange={(e) => updateLine(line.key, { description: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unit_price}
                        onChange={(e) => updateLine(line.key, { unit_price: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.tax_rate}
                        onChange={(e) => updateLine(line.key, { tax_rate: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-slate-900">
                      {formatMoney(lineTotal, symbol)}
                    </td>
                    <td className="px-2 py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => removeRow(line.key)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Discount type">
              <Select value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
                <option value="fixed">Fixed amount</option>
                <option value="percent">Percentage</option>
              </Select>
            </Field>
            <Field label={discountType === "percent" ? "Discount (%)" : "Discount amount"}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <Field label="Terms" className="sm:col-span-2">
              <Textarea value={terms} onChange={(e) => setTerms(e.target.value)} />
            </Field>
          </div>
        </Card>
      </div>
    </form>
  );
}
