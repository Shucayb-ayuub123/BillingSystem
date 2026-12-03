import { query, queryOne, withTransaction } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";
import { round } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

type RawItem = {
  product_id?: string | null;
  description?: string;
  quantity?: number | string;
  unit_price?: number | string;
  tax_rate?: number | string;
};

function computeTotals(items: RawItem[], discountType: string, discountValue: number) {
  let subtotal = 0;
  let taxAmount = 0;
  const lines = items.map((item, index) => {
    const description = String(item.description ?? "").trim();
    if (!description) throw new ApiError(`Line ${index + 1}: description is required`, 422);
    const qty = toNumber(item.quantity, 1);
    const price = toNumber(item.unit_price, 0);
    const rate = toNumber(item.tax_rate, 0);
    if (qty <= 0) throw new ApiError(`Line ${index + 1}: quantity must be greater than zero`, 422);
    if (price < 0) throw new ApiError(`Line ${index + 1}: price cannot be negative`, 422);
    const lineTotal = round(qty * price);
    subtotal += lineTotal;
    taxAmount += lineTotal * (rate / 100);
    return { ...item, description, qty, price, rate, lineTotal };
  });
  subtotal = round(subtotal);
  taxAmount = round(taxAmount);
  const discountAmount =
    discountType === "percent"
      ? round((subtotal * toNumber(discountValue)) / 100)
      : round(toNumber(discountValue));
  const safeDiscount = Math.min(Math.max(discountAmount, 0), subtotal);
  const total = round(Math.max(0, subtotal - safeDiscount + taxAmount));
  return { lines, subtotal, taxAmount, discountAmount: safeDiscount, total };
}

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission("invoices:view");
    const { id } = await params;

    const invoice = await queryOne(
      `SELECT i.*, c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              c.company AS customer_company, c.address AS customer_address,
              c.city AS customer_city, c.country AS customer_country,
              (i.total - i.amount_paid) AS balance,
              CASE
                WHEN i.status IN ('cancelled','paid','draft') THEN i.status
                WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE AND (i.total - i.amount_paid) > 0.009 THEN 'overdue'
                ELSE i.status
              END AS display_status
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = $1`,
      [id]
    );
    if (!invoice) throw new ApiError("Invoice not found", 404);

    const [items, payments] = await Promise.all([
      query(
        "SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY position ASC",
        [id]
      ),
      query(
        `SELECT p.*, u.name AS created_by_name
         FROM payments p LEFT JOIN users u ON u.id = p.created_by
         WHERE p.invoice_id = $1 ORDER BY p.paid_at DESC`,
        [id]
      ),
    ]);

    return json({ invoice, items, payments });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    await requirePermission("invoices:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const existing = await queryOne<{ status: string; amount_paid: string }>(
      "SELECT status, amount_paid FROM invoices WHERE id = $1",
      [id]
    );
    if (!existing) throw new ApiError("Invoice not found", 404);
    if (existing.status === "cancelled") throw new ApiError("Cancelled invoices cannot be edited", 400);

    const customerId = body.customer_id ? String(body.customer_id) : null;
    if (!customerId) throw new ApiError("Customer is required", 422);

    const rawItems: RawItem[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) throw new ApiError("At least one line item is required", 422);

    const discountType = body.discount_type === "percent" ? "percent" : "fixed";
    const discountValue = toNumber(body.discount_value);
    const { lines, subtotal, taxAmount, discountAmount, total } = computeTotals(
      rawItems,
      discountType,
      discountValue
    );

    const amountPaid = toNumber(existing.amount_paid);
    let newStatus = existing.status;
    if (existing.status !== "cancelled") {
      if (total > 0 && amountPaid >= total - 0.009) newStatus = "paid";
      else if (amountPaid > 0) newStatus = "partially_paid";
      else if (["paid", "partially_paid", "overdue"].includes(existing.status))
        newStatus = ["draft", "pending"].includes(body.status) ? body.status : "pending";
      else if (["draft", "pending"].includes(body.status)) newStatus = body.status;
    }

    const invoice = await withTransaction(async (tx) => {
      const rows = await tx.query(
        `UPDATE invoices SET
          customer_id = $1, status = $2, issue_date = $3, due_date = $4, subtotal = $5,
          discount_type = $6, discount_value = $7, discount_amount = $8, tax_amount = $9,
          total = $10, notes = $11, terms = $12, updated_at = now()
         WHERE id = $13 RETURNING *`,
        [
          customerId,
          newStatus,
          body.issue_date || new Date().toISOString().slice(0, 10),
          body.due_date || null,
          subtotal,
          discountType,
          discountValue,
          discountAmount,
          taxAmount,
          total,
          body.notes || null,
          body.terms || null,
          id,
        ]
      );
      await tx.query("DELETE FROM invoice_items WHERE invoice_id = $1", [id]);
      let position = 0;
      for (const line of lines) {
        await tx.query(
          `INSERT INTO invoice_items
            (invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total, position)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [id, line.product_id || null, line.description, line.qty, line.price, line.rate, line.lineTotal, position++]
        );
      }
      return rows[0];
    });

    return json({ invoice });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requirePermission("invoices:delete");
    const { id } = await params;
    const invoice = await queryOne<{ status: string }>(
      "SELECT status FROM invoices WHERE id = $1",
      [id]
    );
    if (!invoice) throw new ApiError("Invoice not found", 404);
    if (invoice.status === "cancelled") return json({ ok: true, alreadyCancelled: true });

    await query(
      "UPDATE invoices SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1",
      [id]
    );
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
