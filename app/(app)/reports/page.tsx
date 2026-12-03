"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import * as XLSX from "xlsx";
import { api, errorMessage } from "@/lib/client";
import { formatDate, formatMoney } from "@/lib/utils";
import { useCurrency } from "@/components/currency";
import { downloadReportPdf } from "@/lib/pdf";
import RevenueChart from "@/components/revenue-chart";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Spinner,
} from "@/components/ui";

type ReportData = {
  type: string;
  from: string;
  to: string;
  summary: Record<string, number>;
  series?: { label: string; revenue?: number; expenses?: number; profit?: number; count?: number }[];
  rows: Record<string, string | number | null>[];
};

const TABS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "annual", label: "Annual" },
  { key: "profit-loss", label: "Profit & Loss" },
  { key: "customer", label: "Customers" },
  { key: "outstanding", label: "Outstanding" },
  { key: "expense", label: "Expenses" },
];

const TITLES: Record<string, string> = {
  daily: "Daily revenue report",
  weekly: "Weekly revenue report",
  monthly: "Monthly revenue report",
  annual: "Annual revenue report",
  "profit-loss": "Profit and loss report",
  customer: "Customer payment report",
  outstanding: "Outstanding balance report",
  expense: "Expense report",
};

function buildTable(data: ReportData, symbol: string) {
  const money = (v: string | number | null | undefined) => formatMoney(v ?? 0, symbol);

  switch (data.type) {
    case "customer":
      return {
        head: ["Customer", "Email", "Invoices", "Invoiced", "Paid", "Outstanding"],
        rows: data.rows.map((r) => [
          String(r.name ?? ""),
          String(r.email ?? "—"),
          Number(r.invoice_count ?? 0),
          money(r.invoiced),
          money(r.paid),
          money(r.outstanding),
        ]),
        exportRows: data.rows.map((r) => ({
          Customer: r.name,
          Email: r.email,
          Invoices: r.invoice_count,
          Invoiced: Number(r.invoiced),
          Paid: Number(r.paid),
          Outstanding: Number(r.outstanding),
        })),
      };
    case "outstanding":
      return {
        head: ["Invoice", "Customer", "Due date", "Days overdue", "Total", "Paid", "Balance", "Status"],
        rows: data.rows.map((r) => [
          String(r.invoice_number ?? ""),
          String(r.customer_name ?? "—"),
          formatDate(r.due_date as string),
          Number(r.days_overdue ?? 0),
          money(r.total),
          money(r.amount_paid),
          money(r.balance),
          String(r.display_status ?? ""),
        ]),
        exportRows: data.rows.map((r) => ({
          Invoice: r.invoice_number,
          Customer: r.customer_name,
          DueDate: r.due_date,
          DaysOverdue: r.days_overdue,
          Total: Number(r.total),
          Paid: Number(r.amount_paid),
          Balance: Number(r.balance),
          Status: r.display_status,
        })),
      };
    case "expense":
      return {
        head: ["Date", "Description", "Category", "Vendor", "Method", "Amount"],
        rows: data.rows.map((r) => [
          formatDate(r.expense_date as string),
          String(r.description ?? ""),
          String(r.category ?? ""),
          String(r.vendor ?? "—"),
          String(r.payment_method ?? ""),
          money(r.amount),
        ]),
        exportRows: data.rows.map((r) => ({
          Date: r.expense_date,
          Description: r.description,
          Category: r.category,
          Vendor: r.vendor,
          Method: r.payment_method,
          Amount: Number(r.amount),
        })),
      };
    case "profit-loss":
      return {
        head: ["Period", "Revenue", "Expenses", "Profit"],
        rows: (data.series ?? []).map((r) => [
          r.label,
          money(r.revenue),
          money(r.expenses),
          money(r.profit),
        ]),
        exportRows: (data.series ?? []).map((r) => ({
          Period: r.label,
          Revenue: r.revenue,
          Expenses: r.expenses,
          Profit: r.profit,
        })),
      };
    default:
      return {
        head: ["Period", "Revenue", "Expenses", "Profit"],
        rows: (data.series ?? []).map((r) => [
          r.label,
          money(r.revenue),
          money(r.expenses),
          money(r.profit),
        ]),
        exportRows: (data.series ?? []).map((r) => ({
          Period: r.label,
          Revenue: r.revenue,
          Expenses: r.expenses,
          Profit: r.profit,
        })),
      };
  }
}

export default function ReportsPage() {
  const { symbol, companyName } = useCurrency();
  const [type, setType] = useState("monthly");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ type });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await api<ReportData>(`/api/reports?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [type, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const table = useMemo(() => (data ? buildTable(data, symbol) : null), [data, symbol]);

  const summaryCards = useMemo(() => {
    if (!data) return [];
    const s = data.summary;
    const m = (v: number) => formatMoney(v, symbol);
    switch (data.type) {
      case "customer":
        return [
          { label: "Total invoiced", value: m(s.invoiced ?? 0) },
          { label: "Total paid", value: m(s.paid ?? 0) },
          { label: "Outstanding", value: m(s.outstanding ?? 0) },
          { label: "Customers", value: String(data.rows.length) },
        ];
      case "outstanding":
        return [
          { label: "Outstanding", value: m(s.outstanding ?? 0) },
          { label: "Open invoices", value: String(s.count ?? 0) },
          { label: "Overdue invoices", value: String(s.overdue_count ?? 0) },
        ];
      case "expense":
        return [
          { label: "Total expenses", value: m(s.expenses ?? 0) },
          { label: "Transactions", value: String(s.count ?? 0) },
        ];
      case "profit-loss":
        return [
          { label: "Revenue", value: m(s.revenue ?? 0) },
          { label: "Expenses", value: m(s.expenses ?? 0) },
          { label: "Net profit", value: m(s.profit ?? 0) },
          { label: "Margin", value: `${s.margin ?? 0}%` },
        ];
      default:
        return [
          { label: "Revenue", value: m(s.revenue ?? 0) },
          { label: "Expenses", value: m(s.expenses ?? 0) },
          { label: "Profit", value: m(s.profit ?? 0) },
          { label: "Invoiced", value: m(s.invoiced ?? 0) },
        ];
    }
  }, [data, symbol]);

  const chartData = useMemo(() => {
    if (!data?.series) return [];
    return data.series.map((r) => ({
      month: r.label,
      revenue: r.revenue ?? 0,
      expenses: r.expenses ?? 0,
    }));
  }, [data]);

  function exportPdf() {
    if (!data || !table) return;
    downloadReportPdf(
      TITLES[data.type] ?? "Report",
      summaryCards,
      table.head,
      table.rows,
      { company_name: companyName, currency_symbol: symbol }
    );
  }

  function exportExcel() {
    if (!data || !table) return;
    const ws = XLSX.utils.json_to_sheet(table.exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `${(TITLES[data.type] ?? "report").replace(/\s+/g, "-")}.xlsx`);
  }

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Analyze revenue, customers, balances and expenses."
        actions={
          <>
            <Button variant="secondary" onClick={exportPdf} disabled={!data}>
              <FileText className="h-4 w-4" /> PDF
            </Button>
            <Button variant="secondary" onClick={exportExcel} disabled={!data}>
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
            <Button variant="secondary" onClick={load} loading={loading}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
          </>
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setType(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  type === tab.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">From</label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">To</label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
        </div>
      </Card>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <div className="flex h-64 items-center justify-center text-brand-600">
          <Spinner className="h-8 w-8" />
        </div>
      ) : !data ? (
        <Alert>No report data.</Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((c) => (
              <Card key={c.label} className="p-5">
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{c.value}</p>
              </Card>
            ))}
          </div>

          <div className="mt-2 text-xs text-slate-400">
            {formatDate(data.from)} → {formatDate(data.to)}
          </div>

          {chartData.length > 0 && (
            <Card className="mt-4 p-5">
              <h2 className="mb-4 text-base font-semibold text-slate-900">
                {data.type === "expense" ? "Expenses by category" : "Revenue vs expenses"}
              </h2>
              <RevenueChart
                data={
                  data.type === "expense"
                    ? chartData.map((c) => ({ ...c, revenue: c.expenses, expenses: 0 }))
                    : chartData
                }
                symbol={symbol}
              />
            </Card>
          )}

          <Card className="mt-4">
            <div className="px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">{TITLES[data.type]}</h2>
            </div>
            {!table || table.rows.length === 0 ? (
              <EmptyState title="No data for this period" description="Try adjusting the date range." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="table-head">
                    <tr>
                      {table.head.map((h) => (
                        <th key={h} className="px-4 py-2.5">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {table.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {row.map((cell, j) => (
                          <td
                            key={j}
                            className={`table-cell ${
                              j >= table.head.length - 4 ? "text-right" : ""
                            }`}
                          >
                            {j === table.head.length - 1 && data.type === "outstanding" ? (
                              <Badge tone={(String(cell) === "overdue" ? "red" : "amber") as "red" | "amber"}>
                                {String(cell)}
                              </Badge>
                            ) : (
                              String(cell)
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {["daily", "weekly", "monthly", "annual"].includes(data.type) && data.rows.length > 0 && (
            <Card className="mt-4">
              <div className="px-5 py-4">
                <h3 className="text-sm font-semibold text-slate-900">Payment details</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="table-head">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Invoice</th>
                      <th className="px-4 py-2.5">Customer</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Reference</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.rows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="table-cell text-slate-500">{formatDate(r.paid_at as string)}</td>
                        <td className="table-cell text-slate-700">{r.invoice_number ?? "—"}</td>
                        <td className="table-cell text-slate-700">{r.customer_name ?? "—"}</td>
                        <td className="table-cell text-slate-500">{r.method}</td>
                        <td className="table-cell text-slate-500">{r.reference ?? "—"}</td>
                        <td className="table-cell text-right font-medium text-slate-900">
                          {formatMoney(r.amount ?? 0, symbol)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={exportPdf}>
              <Download className="h-4 w-4" /> Export PDF
            </Button>
            <Button variant="secondary" onClick={exportExcel}>
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
