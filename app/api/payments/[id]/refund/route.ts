import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";
import { refreshInvoiceStatus } from "@/lib/invoices";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    await requirePermission("payments:update");
    const { id } = await params;

    const payment = await queryOne<{ id: string; invoice_id: string | null; status: string }>(
      "SELECT id, invoice_id, status FROM payments WHERE id = $1",
      [id]
    );
    if (!payment) throw new ApiError("Payment not found", 404);
    if (payment.status === "refunded") throw new ApiError("This payment is already refunded", 400);

    await queryOne("UPDATE payments SET status = 'refunded' WHERE id = $1 RETURNING id", [id]);
    if (payment.invoice_id) {
      await refreshInvoiceStatus(payment.invoice_id);
    }
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
