import { queryOne, query } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { invoiceEmail, sendEmail } from "@/lib/email";
import { formatMoney, formatDate } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    await requirePermission("invoices:update");
    const { id } = await params;
    const settings = await getSettings();

    const invoice = await queryOne<{
      id: string;
      invoice_number: string;
      customer_name: string | null;
      customer_email: string | null;
      total: string;
      due_date: string | null;
      status: string;
    }>(
      `SELECT i.id, i.invoice_number, i.total, i.due_date, i.status,
              c.name AS customer_name, c.email AS customer_email
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = $1`,
      [id]
    );
    if (!invoice) throw new ApiError("Invoice not found", 404);
    if (invoice.status === "cancelled") throw new ApiError("Cannot send a cancelled invoice", 400);
    if (!invoice.customer_email) throw new ApiError("Customer has no email address", 422);

    const result = await sendEmail({
      to: invoice.customer_email,
      subject: `Invoice ${invoice.invoice_number} from ${settings.company_name}`,
      type: "invoice",
      invoiceId: invoice.id,
      html: invoiceEmail({
        customerName: invoice.customer_name ?? "Customer",
        companyName: settings.company_name,
        invoiceNumber: invoice.invoice_number,
        total: formatMoney(invoice.total, settings.currency_symbol),
        dueDate: formatDate(invoice.due_date),
      }),
    });

    if (invoice.status === "draft") {
      await query("UPDATE invoices SET status = 'pending', updated_at = now() WHERE id = $1", [id]);
    }

    return json({ ...result, ok: true });
  } catch (error) {
    return handleError(error);
  }
}
