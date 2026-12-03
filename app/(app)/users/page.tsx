"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, ShieldCheck, KeyRound } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { formatDate } from "@/lib/utils";
import { ROLE_LABELS, ROLES, can, type Role } from "@/lib/rbac";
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
} from "@/components/ui";

type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
};

const EMPTY = { name: "", email: "", role: "cashier" as Role, is_active: true, password: "" };

const ROLE_TONE: Record<Role, "indigo" | "blue" | "green" | "amber"> = {
  admin: "indigo",
  manager: "blue",
  cashier: "green",
  accountant: "amber",
};

export default function UsersPage() {
  const { role } = useCurrency();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [pwError, setPwError] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ users: User[] }>("/api/users");
      setUsers(res.users);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setFormError("");
    setOpen(true);
  }

  function openEdit(u: User) {
    setEditing(u);
    setForm({ name: u.name, email: u.email, role: u.role, is_active: u.is_active, password: "" });
    setFormError("");
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        await api(`/api/users/${editing.id}`, { method: "PUT", body: JSON.stringify(form) });
      } else {
        await api("/api/users", { method: "POST", body: JSON.stringify(form) });
      }
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(u: User) {
    if (!confirm(`Delete user "${u.name}"?`)) return;
    try {
      await api(`/api/users/${u.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwSaving(true);
    setPwError("");
    try {
      await api("/api/auth/change-password", { method: "POST", body: JSON.stringify(pw) });
      setPwOpen(false);
      setPw({ current_password: "", new_password: "" });
      alert("Password updated.");
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setPwSaving(false);
    }
  }

  function update(key: keyof typeof form, value: string | boolean) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  return (
    <div>
      <PageHeader
        title="User Management"
        subtitle="Manage team members, roles and access."
        actions={
          <>
            <Button variant="secondary" onClick={() => setPwOpen(true)}>
              <KeyRound className="h-4 w-4" /> Change my password
            </Button>
            {can(role, "users:create") && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add User
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Role permissions</p>
          <p className="mt-1 text-sm text-slate-700">
            Admin has full access. Manager handles customers, invoices, payments and reports.
            Cashier creates invoices and payments. Accountant manages expenses, payments and reports.
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Active users</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {users.filter((u) => u.is_active).length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total users</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{users.length}</p>
        </Card>
      </div>

      <Card>
        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}
        {loading ? (
          <TableSkeleton rows={5} />
        ) : users.length === 0 ? (
          <EmptyState icon={<ShieldCheck className="h-10 w-10" />} title="No users" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABELS[u.role]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={u.is_active ? "green" : "slate"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{formatDate(u.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {can(role, "users:update") && (
                          <Button variant="ghost" size="sm" title="Edit" onClick={() => openEdit(u)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {can(role, "users:delete") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => remove(u)}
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
        title={editing ? "Edit user" : "Add user"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="user-form" type="submit" loading={saving}>
              {editing ? "Save changes" : "Create user"}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={save} className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <Field label="Full name *">
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </Field>
          <Field label="Email *">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Role">
              <Select value={form.role} onChange={(e) => update("role", e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={form.is_active ? "true" : "false"}
                onChange={(e) => update("is_active", e.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </Field>
          </div>
          <Field label={editing ? "New password (optional)" : "Password *"}>
            <Input
              type="password"
              placeholder={editing ? "Leave blank to keep current" : "At least 6 characters"}
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              required={!editing}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        title="Change password"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPwOpen(false)}>
              Cancel
            </Button>
            <Button form="pw-form" type="submit" loading={pwSaving}>
              Update password
            </Button>
          </>
        }
      >
        <form id="pw-form" onSubmit={changePassword} className="space-y-4">
          {pwError && <Alert>{pwError}</Alert>}
          <Field label="Current password">
            <Input
              type="password"
              value={pw.current_password}
              onChange={(e) => setPw((p) => ({ ...p, current_password: e.target.value }))}
              required
            />
          </Field>
          <Field label="New password">
            <Input
              type="password"
              value={pw.new_password}
              onChange={(e) => setPw((p) => ({ ...p, new_password: e.target.value }))}
              required
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
