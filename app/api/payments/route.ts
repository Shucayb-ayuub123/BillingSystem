import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";
import { refreshInvoiceStatus } from "@/lib/invoices";
import { getSettings } from "@/lib/settings";
import { paymentEmail, sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS } from "@/lib/status";

export async function GET(request: Request) {
  try {
    await requirePermission("payments:view");
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const method = (searchParams.get("method") ?? "").trim();
    const from = (searchParams.get("from") ?? "").trim();
    const to = (searchParams.get("to") ?? "").trim();

    const payments = await query(
      `SELECT p.*, i.invoice_number, c.name AS customer_name, u.name AS created_by_name
       FROM payments p
       LEFT JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN customers c ON c.id = p.customer_id
       LEFT JOIN users u ON u.id = p.created_by
       WHERE ($1 = '' OR i.invoice_number ILIKE $2 OR c.name ILIKE $2 OR p.reference ILIKE $2)
         AND ($3 = '' OR p.method = $3)
         AND ($4 = '' OR p.paid_at >= $4::date)
         AND ($5 = '' OR p.paid_at < ($5::date + INTERVAL '1 day'))
       ORDER BY p.paid_at DESC
       LIMIT 500`,
      [search, `%${search}%`, method, from, to]
    );
    return json({ payments });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("payments:create");
    const body = await request.json().catch(() => ({}));
    const invoiceId = String(body.invoice_id ?? "");
    const amount = toNumber(body.amount);
    if (!invoiceId) throw new ApiError("Invoice is required", 422);
    if (amount <= 0) throw new ApiError("Payment amount must be greater than zero", 422);

    const invoice = await queryOne<{
      id: string;
      status: string;
      total: string;
      amount_paid: string;
      invoice_number: string;
      customer_id: string | null;
      customer_name: string | null;
      customer_email: string | null;
    }>(
      `SELECT i.id, i.status, i.total, i.amount_paid, i.invoice_number, i.customer_id,
              c.name AS customer_name, c.email AS customer_email
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = $1`,
      [invoiceId]
    );
    if (!invoice) throw new ApiError("Invoice not found", 404);
    if (invoice.status === "cancelled") throw new ApiError("Cannot pay a cancelled invoice", 400);

    const balance = Number(invoice.total) - Number(invoice.amount_paid);
    if (amount > balance + 0.01) {
      throw new ApiError(
        `Payment exceeds the outstanding balance of ${balance.toFixed(2)}`,
        422
      );
    }

    const method = ["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"].includes(
      body.method
    )
      ? body.method
      : "cash";

    const payment = await queryOne(
      `INSERT INTO payments (invoice_id, customer_id, amount, method, reference, notes, created_by, paid_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7, COALESCE($8::timestamptz, now()))
       RETURNING *`,
      [
        invoiceId,
        invoice.customer_id,
        amount,
        method,
        body.reference || null,
        body.notes || null,
        session.id,
        body.paid_at || null,
      ]
    );

    const updated = await refreshInvoiceStatus(invoiceId);

    let emailResult: unknown = null;
    if (body.send_receipt && invoice.customer_email) {
      const settings = await getSettings();
      emailResult = await sendEmail({
        to: invoice.customer_email,
        subject: `Payment received for invoice ${invoice.invoice_number}`,
        type: "payment_receipt",
        invoiceId,
        html: paymentEmail({
          customerName: invoice.customer_name ?? "Customer",
          companyName: settings.company_name,
          invoiceNumber: invoice.invoice_number,
          amount: formatMoney(amount, settings.currency_symbol),
          method: PAYMENT_METHOD_LABELS[method] ?? method,
        }),
      });
    }

    return json({ payment, invoice: updated, email: emailResult }, 201);
  } catch (error) {
    return handleError(error);
  }
}
