export type InvoiceStatus =
  | "draft"
  | "pending"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export type InvoiceLike = {
  status: InvoiceStatus | string;
  due_date?: string | Date | null;
  total?: number | string | null;
  amount_paid?: number | string | null;
};

export function displayInvoiceStatus(inv: InvoiceLike): InvoiceStatus {
  const status = inv.status as InvoiceStatus;
  if (status === "cancelled" || status === "paid" || status === "draft") return status;
  const balance = Number(inv.total ?? 0) - Number(inv.amount_paid ?? 0);
  if (inv.due_date) {
    const due = new Date(inv.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (due < today && balance > 0.009) return "overdue";
  }
  return status;
}

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  partially_paid: "Partially Paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export const STATUS_STYLES: Record<InvoiceStatus, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  partially_paid: "bg-blue-50 text-blue-700 ring-blue-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  overdue: "bg-rose-50 text-rose-700 ring-rose-200",
  cancelled: "bg-slate-100 text-slate-500 ring-slate-200",
};

export const PAYMENT_METHODS = ["cash", "bank_transfer", "mobile_money"] as const;
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  mobile_money: "Mobile Money",
  card: "Card",
  cheque: "Cheque",
  other: "Other",
};

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Utilities",
  "Salaries",
  "Software",
  "Marketing",
  "Travel",
  "Office Supplies",
  "Taxes",
  "Maintenance",
  "General",
];
