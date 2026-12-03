import { query, queryOne } from "@/lib/db";
import { handleError, json, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export async function GET() {
  try {
    await requirePermission("dashboard:view");

    const [stats, monthlyRevenue, invoiceStatus, recentPayments, topCustomers, settings] =
      await Promise.all([
        queryOne<Record<string, string | number>>(
          `SELECT
             (SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'completed') AS total_revenue,
             (SELECT COUNT(*)::int FROM invoices WHERE status <> 'cancelled') AS total_invoices,
             (SELECT COUNT(*)::int FROM invoices WHERE status = 'paid') AS paid_invoices,
             (SELECT COUNT(*)::int FROM invoices
                WHERE status NOT IN ('paid','draft','cancelled')
                  AND (due_date IS NULL OR due_date >= CURRENT_DATE)) AS unpaid_invoices,
             (SELECT COUNT(*)::int FROM invoices
                WHERE status NOT IN ('paid','draft','cancelled')
                  AND due_date < CURRENT_DATE AND (total - amount_paid) > 0.009) AS overdue_invoices,
             (SELECT COALESCE(SUM(total - amount_paid),0) FROM invoices
                WHERE status NOT IN ('paid','draft','cancelled')) AS outstanding,
             (SELECT COALESCE(SUM(amount),0) FROM expenses) AS total_expenses,
             (SELECT COUNT(*)::int FROM customers) AS customer_count,
             (SELECT COUNT(*)::int FROM products WHERE is_active = true) AS product_count,
             (SELECT COALESCE(SUM(amount),0) FROM payments
                WHERE status = 'completed'
                  AND date_trunc('month', paid_at) = date_trunc('month', now())) AS revenue_this_month,
             (SELECT COALESCE(SUM(amount),0) FROM expenses
                WHERE date_trunc('month', expense_date) = date_trunc('month', now())) AS expenses_this_month`
        ),
        query(
          `WITH months AS (
             SELECT generate_series(
               date_trunc('month', now()) - interval '11 months',
               date_trunc('month', now()),
               interval '1 month'
             ) AS month
           )
           SELECT to_char(m.month, 'YYYY-MM') AS month,
             COALESCE((SELECT SUM(p.amount) FROM payments p
               WHERE p.status = 'completed' AND date_trunc('month', p.paid_at) = m.month), 0) AS revenue,
             COALESCE((SELECT SUM(e.amount) FROM expenses e
               WHERE date_trunc('month', e.expense_date) = m.month), 0) AS expenses
           FROM months m ORDER BY m.month`
        ),
        query(
          `SELECT display_status AS status, COUNT(*)::int AS count FROM (
             SELECT CASE
               WHEN status IN ('cancelled','paid','draft') THEN status
               WHEN due_date IS NOT NULL AND due_date < CURRENT_DATE AND (total - amount_paid) > 0.009 THEN 'overdue'
               ELSE status END AS display_status
             FROM invoices
           ) t GROUP BY display_status`
        ),
        query(
          `SELECT p.id, p.amount, p.method, p.paid_at, p.status,
                  i.invoice_number, c.name AS customer_name
           FROM payments p
           LEFT JOIN invoices i ON i.id = p.invoice_id
           LEFT JOIN customers c ON c.id = p.customer_id
           ORDER BY p.paid_at DESC LIMIT 8`
        ),
        query(
          `SELECT c.id, c.name, COALESCE(SUM(p.amount) FILTER (WHERE p.status='completed'),0) AS paid,
                  COUNT(DISTINCT i.id)::int AS invoice_count
           FROM customers c
           LEFT JOIN payments p ON p.customer_id = c.id
           LEFT JOIN invoices i ON i.customer_id = c.id
           GROUP BY c.id, c.name
           ORDER BY paid DESC LIMIT 5`
        ),
        getSettings(),
      ]);

    return json({
      stats: stats ?? {},
      monthlyRevenue,
      invoiceStatus,
      recentPayments,
      topCustomers,
      settings: {
        company_name: settings.company_name,
        currency_symbol: settings.currency_symbol,
        currency: settings.currency,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
