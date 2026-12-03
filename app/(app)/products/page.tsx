"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, Package, Tags, Power } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatMoney } from "@/lib/utils";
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

type Product = {
  id: string;
  name: string;
  sku: string | null;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  kind: "product" | "service";
  price: string;
  tax_rate: string;
  unit: string;
  is_active: boolean;
};
type Category = { id: string; name: string; kind: string; product_count: number };

const EMPTY = {
  name: "",
  sku: "",
  description: "",
  category_id: "",
  kind: "product",
  price: "0",
  tax_rate: "0",
  unit: "unit",
  is_active: true,
};

export default function ProductsPage() {
  const { symbol, role } = useCurrency();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [error, setError] = useState("");

  const [productOpen, setProductOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [catOpen, setCatOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", kind: "product" });
  const [catError, setCatError] = useState("");
  const [catSaving, setCatSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, c] = await Promise.all([
        api<{ products: Product[] }>(
          `/api/products?search=${encodeURIComponent(search)}&kind=${kindFilter}`
        ),
        api<{ categories: Category[] }>("/api/categories"),
      ]);
      setProducts(p.products);
      setCategories(c.categories);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, kindFilter]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setFormError("");
    setProductOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku ?? "",
      description: p.description ?? "",
      category_id: p.category_id ?? "",
      kind: p.kind,
      price: String(p.price),
      tax_rate: String(p.tax_rate),
      unit: p.unit,
      is_active: p.is_active,
    });
    setFormError("");
    setProductOpen(true);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        ...form,
        category_id: form.category_id || null,
        price: Number(form.price),
        tax_rate: Number(form.tax_rate),
      };
      if (editing) {
        await api(`/api/products/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
      }
      setProductOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: Product) {
    try {
      await api(`/api/products/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...p, is_active: !p.is_active }),
      });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function remove(p: Product) {
    if (!confirm(`Delete "${p.name}"? Products used in invoices are deactivated instead.`)) return;
    try {
      await api(`/api/products/${p.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatSaving(true);
    setCatError("");
    try {
      await api("/api/categories", { method: "POST", body: JSON.stringify(catForm) });
      setCatForm({ name: "", kind: "product" });
      await load();
    } catch (err) {
      setCatError(errorMessage(err));
    } finally {
      setCatSaving(false);
    }
  }

  async function removeCategory(c: Category) {
    if (Number(c.product_count) > 0) {
      alert("This category has products. Reassign them before deleting.");
      return;
    }
    if (!confirm(`Delete category "${c.name}"?`)) return;
    try {
      await api(`/api/categories/${c.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  function update(key: keyof typeof form, value: string | boolean) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const filteredCategories = categories.filter((c) => c.kind === form.kind);

  return (
    <div>
      <PageHeader
        title="Products & Services"
        subtitle="Manage your catalog, pricing and categories."
        actions={
          <>
            {can(role, "products:update") && (
              <Button variant="secondary" onClick={() => setCatOpen(true)}>
                <Tags className="h-4 w-4" /> Categories
              </Button>
            )}
            {can(role, "products:create") && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add Product
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search products and services…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { key: "", label: "All" },
              { key: "product", label: "Products" },
              { key: "service", label: "Services" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setKindFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  kindFilter === tab.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Package className="h-10 w-10" />}
            title="No products or services"
            description="Add items to your catalog so you can include them in invoices."
            action={
              can(role, "products:create") && (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Add Product
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.sku || "—"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={p.kind === "service" ? "indigo" : "blue"}>{p.kind}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{p.category_name || "—"}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-slate-900">
                      {formatMoney(p.price, symbol)}
                      <span className="ml-1 text-xs font-normal text-slate-400">/ {p.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-slate-500">{p.tax_rate}%</td>
                    <td className="px-4 py-3">
                      <Badge tone={p.is_active ? "green" : "slate"}>
                        {p.is_active ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {can(role, "products:update") && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              title={p.is_active ? "Disable" : "Enable"}
                              onClick={() => toggleActive(p)}
                              className={p.is_active ? "" : "text-emerald-600"}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" title="Edit" onClick={() => openEdit(p)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {can(role, "products:delete") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => remove(p)}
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
        open={productOpen}
        onClose={() => setProductOpen(false)}
        title={editing ? "Edit item" : "Add item"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setProductOpen(false)}>
              Cancel
            </Button>
            <Button form="product-form" type="submit" loading={saving}>
              {editing ? "Save changes" : "Create item"}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={saveProduct} className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name *">
              <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
            </Field>
            <Field label="SKU / Code">
              <Input value={form.sku} onChange={(e) => update("sku", e.target.value)} />
            </Field>
            <Field label="Type">
              <Select
                value={form.kind}
                onChange={(e) => {
                  update("kind", e.target.value);
                  update("category_id", "");
                }}
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
              </Select>
            </Field>
            <Field label="Category">
              <Select
                value={form.category_id}
                onChange={(e) => update("category_id", e.target.value)}
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Price">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => update("price", e.target.value)}
              />
            </Field>
            <Field label="Tax rate (%)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.tax_rate}
                onChange={(e) => update("tax_rate", e.target.value)}
              />
            </Field>
            <Field label="Unit">
              <Input
                placeholder="unit, hour, month…"
                value={form.unit}
                onChange={(e) => update("unit", e.target.value)}
              />
            </Field>
            <Field label="Status">
              <Select
                value={form.is_active ? "true" : "false"}
                onChange={(e) => update("is_active", e.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Disabled</option>
              </Select>
            </Field>
          </div>
          <Field label="Description">
            <Textarea
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title="Product categories"
        size="lg"
      >
        <form onSubmit={addCategory} className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="New category">
              <Input
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Category name"
                required
              />
            </Field>
          </div>
          <div className="w-full sm:w-40">
            <Field label="Type">
              <Select
                value={catForm.kind}
                onChange={(e) => setCatForm((f) => ({ ...f, kind: e.target.value }))}
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
              </Select>
            </Field>
          </div>
          <Button type="submit" loading={catSaving}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </form>
        {catError && <Alert>{catError}</Alert>}
        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {categories.length === 0 && (
            <p className="p-4 text-sm text-slate-400">No categories yet.</p>
          )}
          {categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-slate-800">{c.name}</p>
                <p className="text-xs text-slate-500">
                  {c.kind} · {c.product_count} items
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-rose-600 hover:bg-rose-50"
                onClick={() => removeCategory(c)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
