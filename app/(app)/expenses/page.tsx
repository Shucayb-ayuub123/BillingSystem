"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, Receipt } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatMoney, todayISO } from "@/lib/utils";
import { EXPENSE_CATEGORIES, PAYMENT_METHOD_LABELS } from "@/lib/status";
import { can } from "@/lib/rbac";
import { useCurrency } from "@/components/currency";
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

type Expense = {
  id: string;
  category: string;
  description: string;
  amount: string;
  expense_date: string;
  payment_method: string;
  vendor: string | null;
  notes: string | null;
  created_by_name: string | null;
};

const EMPTY = {
  category: "General",
  description: "",
  amount: "",
  expense_date: todayISO(),
  payment_method: "cash",
  vendor: "",
  notes: "",
};

export default function ExpensesPage() {
  const { symbol, role } = useCurrency();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (category) qs.set("category", category);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await api<{ expenses: Expense[]; total: number }>(
        `/api/expenses?${qs.toString()}`
      );
      setExpenses(res.expenses);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, category, from, to]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, expense_date: todayISO() });
    setFormError("");
    setOpen(true);
  }

  function openEdit(e: Expense) {
    setEditing(e);
    setForm({
      category: e.category,
      description: e.description,
      amount: String(e.amount),
      expense_date: e.expense_date.slice(0, 10),
      payment_method: e.payment_method,
      vendor: e.vendor ?? "",
      notes: e.notes ?? "",
    });
    setFormError("");
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const payload = { ...form, amount: Number(form.amount) };
      if (editing) {
        await api(`/api/expenses/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
      }
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(e: Expense) {
    if (!confirm(`Delete expense "${e.description}"?`)) return;
    try {
      await api(`/api/expenses/${e.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Track your business spending and categories."
        actions={
          can(role, "expenses:create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Expense
            </Button>
          )
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search description or vendor…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
        </div>

        <div className="flex items-center gap-6 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
          <span>{expenses.length} expenses</span>
          <span>
            Total: <strong className="text-slate-800">{formatMoney(total, symbol)}</strong>
          </span>
        </div>

        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-10 w-10" />}
            title="No expenses recorded"
            description="Add business expenses to keep your financial records complete."
            action={
              can(role, "expenses:create") && (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Add Expense
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm text-slate-500">{formatDate(e.expense_date)}</td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{e.description}</td>
                    <td className="px-4 py-3">
                      <Badge tone="indigo">{e.category}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{e.vendor || "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {PAYMENT_METHOD_LABELS[e.payment_method] ?? e.payment_method}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-slate-900">
                      {formatMoney(e.amount, symbol)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {can(role, "expenses:update") && (
                          <Button variant="ghost" size="sm" title="Edit" onClick={() => openEdit(e)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {can(role, "expenses:delete") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => remove(e)}
                          >
                            <Trash2 className="h-4 w-4" />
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
        title={editing ? "Edit expense" : "Add expense"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="expense-form" type="submit" loading={saving}>
              {editing ? "Save changes" : "Add expense"}
            </Button>
          </>
        }
      >
        <form id="expense-form" onSubmit={save} className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <Field label="Description *">
            <Input
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Amount *">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => update("amount", e.target.value)}
                required
              />
            </Field>
            <Field label="Date">
              <Input
                type="date"
                value={form.expense_date}
                onChange={(e) => update("expense_date", e.target.value)}
              />
            </Field>
            <Field label="Category">
              <Select value={form.category} onChange={(e) => update("category", e.target.value)}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Payment method">
              <Select
                value={form.payment_method}
                onChange={(e) => update("payment_method", e.target.value)}
              >
                {["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"].map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m] ?? m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Vendor">
              <Input value={form.vendor} onChange={(e) => update("vendor", e.target.value)} />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
