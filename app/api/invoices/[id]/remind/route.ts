import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { reminderEmail, sendEmail } from "@/lib/email";
import { formatDate, formatMoney } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    await requirePermission("invoices:update");
    const { id } = await params;
    const settings = await getSettings();

    const invoice = await queryOne<{
      id: string;
      invoice_number: string;
      total: string;
      amount_paid: string;
      due_date: string | null;
      status: string;
      customer_name: string | null;
      customer_email: string | null;
    }>(
      `SELECT i.id, i.invoice_number, i.total, i.amount_paid, i.due_date, i.status,
              c.name AS customer_name, c.email AS customer_email
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = $1`,
      [id]
    );
    if (!invoice) throw new ApiError("Invoice not found", 404);
    if (!invoice.customer_email) throw new ApiError("Customer has no email address", 422);
    const balance = Number(invoice.total) - Number(invoice.amount_paid);
    if (balance <= 0) throw new ApiError("This invoice is fully paid", 400);

    const result = await sendEmail({
      to: invoice.customer_email,
      subject: `Payment reminder: invoice ${invoice.invoice_number}`,
      type: "reminder",
      invoiceId: invoice.id,
      html: reminderEmail({
        customerName: invoice.customer_name ?? "Customer",
        companyName: settings.company_name,
        invoiceNumber: invoice.invoice_number,
        balance: formatMoney(balance, settings.currency_symbol),
        dueDate: formatDate(invoice.due_date),
      }),
    });

    return json({ ...result, ok: true });
  } catch (error) {
    return handleError(error);
  }
}
