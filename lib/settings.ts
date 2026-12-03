import { queryOne } from "./db";

export type Settings = {
  id: number;
  company_name: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_id: string | null;
  currency: string;
  currency_symbol: string;
  default_tax_rate: string | number;
  invoice_prefix: string;
  next_invoice_number: number;
  overdue_days: number;
  payment_methods: string[];
  email_from: string | null;
  updated_at: string;
};

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  company_name: "My Company",
  logo_url: null,
  address: null,
  phone: null,
  email: null,
  website: null,
  tax_id: null,
  currency: "USD",
  currency_symbol: "$",
  default_tax_rate: 0,
  invoice_prefix: "INV",
  next_invoice_number: 1,
  overdue_days: 30,
  payment_methods: ["cash", "bank_transfer", "mobile_money"],
  email_from: null,
  updated_at: new Date().toISOString(),
};

export async function getSettings(): Promise<Settings> {
  const row = await queryOne<Settings>("SELECT * FROM settings WHERE id = 1");
  if (!row) return DEFAULT_SETTINGS;
  return {
    ...row,
    payment_methods: Array.isArray(row.payment_methods)
      ? row.payment_methods
      : DEFAULT_SETTINGS.payment_methods,
  };
}
