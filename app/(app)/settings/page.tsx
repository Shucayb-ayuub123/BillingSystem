"use client";

import { useEffect, useState } from "react";
import { Save, Building2, Coins, FileText, Mail, CheckCircle2 } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { can } from "@/lib/rbac";
import { useCurrency } from "@/components/currency";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Spinner,
  Textarea,
} from "@/components/ui";

type Settings = {
  company_name: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_id: string | null;
  currency: string;
  currency_symbol: string;
  default_tax_rate: string;
  invoice_prefix: string;
  next_invoice_number: number;
  overdue_days: number;
  payment_methods: string[];
  email_from: string | null;
};

const METHOD_OPTIONS = ["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"];

export default function SettingsPage() {
  const { role } = useCurrency();
  const editable = can(role, "settings:update");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    api<{ settings: Settings }>("/api/settings")
      .then((res) => setSettings(res.settings))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
  }

  function toggleMethod(method: string) {
    if (!settings) return;
    const set = new Set(settings.payment_methods);
    if (set.has(method)) set.delete(method);
    else set.add(method);
    update("payment_methods", Array.from(set));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await api<{ settings: Settings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      setSuccess("Settings saved successfully.");
      setTimeout(() => setSuccess(""), 3000);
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
  if (!settings) return <Alert>{error || "Unable to load settings."}</Alert>;

  return (
    <form onSubmit={save}>
      <PageHeader
        title="System Settings"
        subtitle="Configure company details, currency, tax and invoice numbering."
        actions={
          editable && (
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" /> Save settings
            </Button>
          )
        }
      />

      {!editable && (
        <div className="mb-4">
          <Alert tone="amber">You have view-only access to settings.</Alert>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert tone="green">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" /> {success}
            </span>
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-brand-600" />
            <h2 className="text-sm font-semibold text-slate-900">Company information</h2>
          </div>
          <div className="space-y-4">
            <Field label="Company name *">
              <Input
                value={settings.company_name}
                onChange={(e) => update("company_name", e.target.value)}
                disabled={!editable}
                required
              />
            </Field>
            <Field label="Logo URL">
              <Input
                value={settings.logo_url ?? ""}
                onChange={(e) => update("logo_url", e.target.value)}
                disabled={!editable}
                placeholder="https://…/logo.png"
              />
            </Field>
            <Field label="Address">
              <Textarea
                value={settings.address ?? ""}
                onChange={(e) => update("address", e.target.value)}
                disabled={!editable}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Phone">
                <Input
                  value={settings.phone ?? ""}
                  onChange={(e) => update("phone", e.target.value)}
                  disabled={!editable}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={settings.email ?? ""}
                  onChange={(e) => update("email", e.target.value)}
                  disabled={!editable}
                />
              </Field>
              <Field label="Website">
                <Input
                  value={settings.website ?? ""}
                  onChange={(e) => update("website", e.target.value)}
                  disabled={!editable}
                />
              </Field>
              <Field label="Tax ID">
                <Input
                  value={settings.tax_id ?? ""}
                  onChange={(e) => update("tax_id", e.target.value)}
                  disabled={!editable}
                />
              </Field>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <Coins className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Currency & tax</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Currency code">
                <Input
                  value={settings.currency}
                  onChange={(e) => update("currency", e.target.value)}
                  disabled={!editable}
                  placeholder="USD"
                />
              </Field>
              <Field label="Currency symbol">
                <Input
                  value={settings.currency_symbol}
                  onChange={(e) => update("currency_symbol", e.target.value)}
                  disabled={!editable}
                  placeholder="$"
                />
              </Field>
              <Field label="Default tax rate (%)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={String(settings.default_tax_rate)}
                  onChange={(e) => update("default_tax_rate", e.target.value as Settings["default_tax_rate"])}
                  disabled={!editable}
                />
              </Field>
              <Field label="Overdue after (days)">
                <Input
                  type="number"
                  min="0"
                  value={String(settings.overdue_days)}
                  onChange={(e) => update("overdue_days", Number(e.target.value))}
                  disabled={!editable}
                />
              </Field>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Invoice numbering</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Prefix">
                <Input
                  value={settings.invoice_prefix}
                  onChange={(e) => update("invoice_prefix", e.target.value)}
                  disabled={!editable}
                />
              </Field>
              <Field label="Next number">
                <Input
                  type="number"
                  min="1"
                  value={String(settings.next_invoice_number)}
                  onChange={(e) => update("next_invoice_number", Number(e.target.value))}
                  disabled={!editable}
                />
              </Field>
            </div>
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Next invoice preview:{" "}
              <span className="font-semibold text-slate-700">
                {settings.invoice_prefix}-{String(settings.next_invoice_number).padStart(5, "0")}
              </span>
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <Mail className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Payments & email</h2>
            </div>
            <Field label="Enabled payment methods">
              <div className="mt-1 flex flex-wrap gap-2">
                {METHOD_OPTIONS.map((m) => {
                  const active = settings.payment_methods.includes(m);
                  return (
                    <button
                      type="button"
                      key={m}
                      disabled={!editable}
                      onClick={() => toggleMethod(m)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                        active
                          ? "bg-brand-50 text-brand-700 ring-brand-200"
                          : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50"
                      } ${!editable ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                      {PAYMENT_METHOD_LABELS[m] ?? m}
                    </button>
                  );
                })}
              </div>
            </Field>
            <div className="mt-4">
              <Field label="Email from address" hint="Used as the sender for Resend emails.">
                <Input
                  value={settings.email_from ?? ""}
                  onChange={(e) => update("email_from", e.target.value)}
                  disabled={!editable}
                  placeholder="Billing <billing@yourdomain.com>"
                />
              </Field>
            </div>
          </Card>
        </div>
      </div>

      {editable && (
        <div className="mt-4 flex justify-end">
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" /> Save settings
          </Button>
        </div>
      )}
    </form>
  );
}
