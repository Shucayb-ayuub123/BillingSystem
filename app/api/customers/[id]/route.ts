import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission("customers:view");
    const { id } = await params;

    const customer = await queryOne("SELECT * FROM customers WHERE id = $1", [id]);
    if (!customer) throw new ApiError("Customer not found", 404);

    const [invoices, payments, stats] = await Promise.all([
      query(
        `SELECT i.*, COALESCE((SELECT json_agg(ii ORDER BY ii.position) FROM invoice_items ii WHERE ii.invoice_id = i.id), '[]') AS items
         FROM invoices i WHERE i.customer_id = $1 ORDER BY i.created_at DESC`,
        [id]
      ),
      query(
        `SELECT p.*, i.invoice_number
         FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id
         WHERE p.customer_id = $1 ORDER BY p.paid_at DESC`,
        [id]
      ),
      queryOne<{
        total_invoiced: string;
        total_paid: string;
        outstanding: string;
        invoice_count: number;
      }>(
        `SELECT
           COALESCE(SUM(i.total) FILTER (WHERE i.status <> 'cancelled'), 0) AS total_invoiced,
           COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.customer_id = $1 AND p.status = 'completed'), 0) AS total_paid,
           COALESCE(SUM(i.total - i.amount_paid) FILTER (WHERE i.status NOT IN ('cancelled','draft')), 0) AS outstanding,
           COUNT(*)::int AS invoice_count
         FROM invoices i WHERE i.customer_id = $1`,
        [id]
      ),
    ]);

    return json({ customer, invoices, payments, stats });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    await requirePermission("customers:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Customer name is required", 422);

    const customer = await queryOne(
      `UPDATE customers SET
        name = $1, email = $2, phone = $3, company = $4, address = $5,
        city = $6, country = $7, notes = $8, is_active = $9, updated_at = now()
       WHERE id = $10
       RETURNING *`,
      [
        name,
        body.email || null,
        body.phone || null,
        body.company || null,
        body.address || null,
        body.city || null,
        body.country || null,
        body.notes || null,
        body.is_active ?? true,
        id,
      ]
    );
    if (!customer) throw new ApiError("Customer not found", 404);
    return json({ customer });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requirePermission("customers:delete");
    const { id } = await params;
    const row = await queryOne<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM invoices WHERE customer_id = $1 AND status <> 'cancelled'",
      [id]
    );
    if ((row?.count ?? 0) > 0) {
      throw new ApiError(
        "This customer has invoices and cannot be deleted. Deactivate instead.",
        409
      );
    }
    const deleted = await queryOne("DELETE FROM customers WHERE id = $1 RETURNING id", [id]);
    if (!deleted) throw new ApiError("Customer not found", 404);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
