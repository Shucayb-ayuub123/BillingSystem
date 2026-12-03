import { query, queryOne, withTransaction } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";
import { round } from "@/lib/utils";

type RawItem = {
  product_id?: string | null;
  description?: string;
  quantity?: number | string;
  unit_price?: number | string;
  tax_rate?: number | string;
};

function normalizeItems(raw: unknown): RawItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ApiError("At least one line item is required", 422);
  }
  return raw.map((item: RawItem, index: number) => {
    const description = String(item.description ?? "").trim();
    if (!description) throw new ApiError(`Line ${index + 1}: description is required`, 422);
    return {
      product_id: item.product_id || null,
      description,
      quantity: toNumber(item.quantity, 1),
      unit_price: toNumber(item.unit_price, 0),
      tax_rate: toNumber(item.tax_rate, 0),
    };
  });
}

function computeTotals(items: RawItem[], discountType: string, discountValue: number) {
  let subtotal = 0;
  let taxAmount = 0;
  const lines = items.map((item, index) => {
    const qty = toNumber(item.quantity, 1);
    const price = toNumber(item.unit_price, 0);
    const rate = toNumber(item.tax_rate, 0);
    if (qty <= 0) throw new ApiError(`Line ${index + 1}: quantity must be greater than zero`, 422);
    if (price < 0) throw new ApiError(`Line ${index + 1}: price cannot be negative`, 422);
    const lineTotal = round(qty * price);
    subtotal += lineTotal;
    taxAmount += lineTotal * (rate / 100);
    return { ...item, qty, price, rate, lineTotal };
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

export async function GET(request: Request) {
  try {
    await requirePermission("invoices:view");
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const status = (searchParams.get("status") ?? "").trim();
    const customerId = (searchParams.get("customer_id") ?? "").trim();
    const from = (searchParams.get("from") ?? "").trim();
    const to = (searchParams.get("to") ?? "").trim();
    const limit = Math.min(Number(searchParams.get("limit") ?? 200) || 200, 500);

    const invoices = await query(
      `WITH inv AS (
         SELECT i.*, c.name AS customer_name, c.email AS customer_email,
           (i.total - i.amount_paid) AS balance,
           CASE
             WHEN i.status IN ('cancelled','paid','draft') THEN i.status
             WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE AND (i.total - i.amount_paid) > 0.009 THEN 'overdue'
             ELSE i.status
           END AS display_status
         FROM invoices i
         LEFT JOIN customers c ON c.id = i.customer_id
       )
       SELECT * FROM inv
       WHERE ($1 = '' OR invoice_number ILIKE $2 OR customer_name ILIKE $2)
         AND ($3 = '' OR display_status = $3)
         AND ($4 = '' OR customer_id = $4::uuid)
         AND ($5 = '' OR issue_date >= $5::date)
         AND ($6 = '' OR issue_date <= $6::date)
       ORDER BY created_at DESC
       LIMIT $7`,
      [search, `%${search}%`, status, customerId, from, to, limit]
    );

    return json({ invoices });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("invoices:create");
    const body = await request.json().catch(() => ({}));
    const customerId = body.customer_id ? String(body.customer_id) : null;
    if (!customerId) throw new ApiError("Customer is required", 422);

    const customer = await queryOne("SELECT id FROM customers WHERE id = $1", [customerId]);
    if (!customer) throw new ApiError("Customer not found", 404);

    const items = normalizeItems(body.items);
    const discountType = body.discount_type === "percent" ? "percent" : "fixed";
    const discountValue = toNumber(body.discount_value);
    const { lines, subtotal, taxAmount, discountAmount, total } = computeTotals(
      items,
      discountType,
      discountValue
    );

    const requestedStatus = ["draft", "pending"].includes(body.status) ? body.status : "draft";

    const created = await withTransaction(async (tx) => {
      const settingRows = await tx.query<{ invoice_prefix: string; next_invoice_number: number }>(
        "SELECT invoice_prefix, next_invoice_number FROM settings WHERE id = 1 FOR UPDATE"
      );
      const setting = settingRows[0] ?? { invoice_prefix: "INV", next_invoice_number: 1 };
      const seq = setting.next_invoice_number;
      const invoiceNumber = `${setting.invoice_prefix}-${String(seq).padStart(5, "0")}`;
      await tx.query("UPDATE settings SET next_invoice_number = $1 WHERE id = 1", [seq + 1]);

      const invoiceRows = await tx.query(
        `INSERT INTO invoices
          (invoice_number, customer_id, status, issue_date, due_date, subtotal, discount_type,
           discount_value, discount_amount, tax_amount, total, amount_paid, notes, terms, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,$14)
         RETURNING *`,
        [
          invoiceNumber,
          customerId,
          requestedStatus,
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
          session.id,
        ]
      );
      const invoice = invoiceRows[0];

      let position = 0;
      for (const line of lines) {
        await tx.query(
          `INSERT INTO invoice_items
            (invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total, position)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [invoice.id, line.product_id, line.description, line.qty, line.price, line.rate, line.lineTotal, position++]
        );
      }

      return invoice;
    });

    return json({ invoice: created }, 201);
  } catch (error) {
    return handleError(error);
  }
}
