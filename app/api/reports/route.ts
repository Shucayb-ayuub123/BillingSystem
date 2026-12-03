import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

const REVENUE_UNITS: Record<string, { unit: string; fmt: string; defaultDays: number }> = {
  daily: { unit: "day", fmt: "YYYY-MM-DD", defaultDays: 30 },
  weekly: { unit: "week", fmt: 'IYYY-"W"IW', defaultDays: 84 },
  monthly: { unit: "month", fmt: "YYYY-MM", defaultDays: 365 },
  annual: { unit: "year", fmt: "YYYY", defaultDays: 365 * 5 },
};

function defaultRange(type: string) {
  const to = new Date();
  const from = new Date();
  const days = type === "annual" ? 365 * 5 : REVENUE_UNITS[type]?.defaultDays ?? 365;
  from.setDate(from.getDate() - days);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export async function GET(request: Request) {
  try {
    await requirePermission("reports:view");
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") ?? "monthly").trim();
    const def = defaultRange(type);
    const from = (searchParams.get("from") ?? def.from).trim();
    const to = (searchParams.get("to") ?? def.to).trim();
    const settings = await getSettings();

    if (["daily", "weekly", "monthly", "annual"].includes(type)) {
      const { unit, fmt } = REVENUE_UNITS[type];

      const revenueSeries = await query<{ label: string; revenue: string; count: number }>(
        `SELECT to_char(date_trunc($1::text, paid_at), $2) AS label,
                COALESCE(SUM(amount),0) AS revenue,
                COUNT(*)::int AS count
         FROM payments
         WHERE status = 'completed' AND paid_at::date BETWEEN $3::date AND $4::date
         GROUP BY 1 ORDER BY MIN(paid_at)`,
        [unit, fmt, from, to]
      );

      const expenseSeries = await query<{ label: string; expenses: string; count: number }>(
        `SELECT to_char(date_trunc($1::text, expense_date), $2) AS label,
                COALESCE(SUM(amount),0) AS expenses,
                COUNT(*)::int AS count
         FROM expenses
         WHERE expense_date BETWEEN $3::date AND $4::date
         GROUP BY 1 ORDER BY MIN(expense_date)`,
        [unit, fmt, from, to]
      );

      const map = new Map<string, { label: string; revenue: number; expenses: number }>();
      for (const r of revenueSeries) {
        map.set(r.label, { label: r.label, revenue: Number(r.revenue), expenses: 0 });
      }
      for (const e of expenseSeries) {
        const row = map.get(e.label) ?? { label: e.label, revenue: 0, expenses: 0 };
        row.expenses = Number(e.expenses);
        map.set(e.label, row);
      }
      const series = Array.from(map.values())
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((r) => ({ ...r, profit: Number((r.revenue - r.expenses).toFixed(2)) }));

      const rows = await query(
        `SELECT p.id, p.amount, p.method, p.reference, p.paid_at, p.status,
                i.invoice_number, c.name AS customer_name
         FROM payments p
         LEFT JOIN invoices i ON i.id = p.invoice_id
         LEFT JOIN customers c ON c.id = p.customer_id
         WHERE p.status = 'completed' AND p.paid_at::date BETWEEN $1::date AND $2::date
         ORDER BY p.paid_at DESC`,
        [from, to]
      );

      const totals = await queryOne<{ revenue: string; expenses: string; payment_count: number; invoiced: string }>(
        `SELECT
           (SELECT COALESCE(SUM(amount),0) FROM payments
             WHERE status='completed' AND paid_at::date BETWEEN $1::date AND $2::date) AS revenue,
           (SELECT COALESCE(SUM(amount),0) FROM expenses
             WHERE expense_date BETWEEN $1::date AND $2::date) AS expenses,
           (SELECT COUNT(*)::int FROM payments
             WHERE status='completed' AND paid_at::date BETWEEN $1::date AND $2::date) AS payment_count,
           (SELECT COALESCE(SUM(total),0) FROM invoices
             WHERE status <> 'cancelled' AND issue_date BETWEEN $1::date AND $2::date) AS invoiced`,
        [from, to]
      );

      const revenue = Number(totals?.revenue ?? 0);
      const expenses = Number(totals?.expenses ?? 0);

      return json({
        type,
        from,
        to,
        currency_symbol: settings.currency_symbol,
        summary: {
          revenue,
          expenses,
          profit: Number((revenue - expenses).toFixed(2)),
          payment_count: totals?.payment_count ?? 0,
          invoiced: Number(totals?.invoiced ?? 0),
        },
        series,
        rows,
      });
    }

    if (type === "customer") {
      const rows = await query(
        `SELECT c.id, c.name, c.email, c.phone,
           COUNT(i.id)::int AS invoice_count,
           COALESCE(SUM(i.total) FILTER (WHERE i.status <> 'cancelled'),0) AS invoiced,
           COALESCE(SUM(i.amount_paid) FILTER (WHERE i.status <> 'cancelled'),0) AS paid,
           COALESCE(SUM(i.total - i.amount_paid) FILTER (WHERE i.status NOT IN ('cancelled','draft')),0) AS outstanding
         FROM customers c
         LEFT JOIN invoices i ON i.customer_id = c.id
           AND i.issue_date BETWEEN $1::date AND $2::date
         GROUP BY c.id
         ORDER BY invoiced DESC`,
        [from, to]
      );
      const summary = rows.reduce(
        (acc: { invoiced: number; paid: number; outstanding: number }, r: Record<string, string>) => {
          acc.invoiced += Number(r.invoiced);
          acc.paid += Number(r.paid);
          acc.outstanding += Number(r.outstanding);
          return acc;
        },
        { invoiced: 0, paid: 0, outstanding: 0 }
      );
      return json({ type, from, to, currency_symbol: settings.currency_symbol, summary, rows });
    }

    if (type === "outstanding") {
      const rows = await query(
        `SELECT i.id, i.invoice_number, i.issue_date, i.due_date, i.total, i.amount_paid,
                (i.total - i.amount_paid) AS balance,
                GREATEST(0, CURRENT_DATE - i.due_date)::int AS days_overdue,
                c.name AS customer_name, c.email AS customer_email,
                CASE
                  WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE THEN 'overdue'
                  ELSE i.status
                END AS display_status
         FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
         WHERE i.status NOT IN ('cancelled','paid','draft') AND (i.total - i.amount_paid) > 0.009
         ORDER BY i.due_date ASC NULLS LAST`,
        []
      );
      const summary = rows.reduce(
        (acc: { outstanding: number; overdue_count: number; count: number }, r: Record<string, string>) => {
          acc.outstanding += Number(r.balance);
          acc.count += 1;
          if (r.display_status === "overdue") acc.overdue_count += 1;
          return acc;
        },
        { outstanding: 0, overdue_count: 0, count: 0 }
      );
      return json({ type, from, to, currency_symbol: settings.currency_symbol, summary, rows });
    }

    if (type === "expense") {
      const rows = await query(
        `SELECT e.*, u.name AS created_by_name
         FROM expenses e LEFT JOIN users u ON u.id = e.created_by
         WHERE e.expense_date BETWEEN $1::date AND $2::date
         ORDER BY e.expense_date DESC`,
        [from, to]
      );
      const series = await query<{ label: string; amount: string; count: number }>(
        `SELECT category AS label, COALESCE(SUM(amount),0) AS amount, COUNT(*)::int AS count
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY category ORDER BY amount DESC`,
        [from, to]
      );
      const total = series.reduce((s: number, r: { amount: string }) => s + Number(r.amount), 0);
      return json({
        type,
        from,
        to,
        currency_symbol: settings.currency_symbol,
        summary: { expenses: total, count: rows.length },
        series: series.map((r: { label: string; amount: string; count: number }) => ({
          label: r.label,
          expenses: Number(r.amount),
          count: r.count,
        })),
        rows,
      });
    }

    if (type === "profit-loss") {
      const series = await query<{ label: string; revenue: string; expenses: string }>(
        `WITH months AS (
           SELECT generate_series(
             date_trunc('month', $1::date),
             date_trunc('month', $2::date),
             interval '1 month'
           ) AS month
         )
         SELECT to_char(m.month, 'YYYY-MM') AS label,
           COALESCE((SELECT SUM(p.amount) FROM payments p
             WHERE p.status='completed' AND date_trunc('month', p.paid_at) = m.month),0) AS revenue,
           COALESCE((SELECT SUM(e.amount) FROM expenses e
             WHERE date_trunc('month', e.expense_date) = m.month),0) AS expenses
         FROM months m ORDER BY m.month`,
        [from, to]
      );
      const mapped = series.map((r: { label: string; revenue: string; expenses: string }) => {
        const revenue = Number(r.revenue);
        const expenses = Number(r.expenses);
        return { label: r.label, revenue, expenses, profit: Number((revenue - expenses).toFixed(2)) };
      });
      const totRevenue = mapped.reduce((s, r) => s + r.revenue, 0);
      const totExpenses = mapped.reduce((s, r) => s + r.expenses, 0);
      return json({
        type,
        from,
        to,
        currency_symbol: settings.currency_symbol,
        summary: {
          revenue: Number(totRevenue.toFixed(2)),
          expenses: Number(totExpenses.toFixed(2)),
          profit: Number((totRevenue - totExpenses).toFixed(2)),
          margin: totRevenue > 0 ? Number(((totRevenue - totExpenses) / totRevenue * 100).toFixed(1)) : 0,
        },
        series: mapped,
        rows: mapped,
      });
    }

    throw new ApiError("Unknown report type", 400);
  } catch (error) {
    return handleError(error);
  }
}

