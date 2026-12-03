import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, str } from "@/lib/auth";

const BASE_SELECT = `
  SELECT c.*,
    (SELECT COUNT(*)::int FROM invoices i WHERE i.customer_id = c.id AND i.status <> 'cancelled') AS invoice_count,
    (SELECT COALESCE(SUM(i.total - i.amount_paid), 0)
       FROM invoices i
       WHERE i.customer_id = c.id AND i.status NOT IN ('cancelled','draft')) AS outstanding,
    (SELECT COALESCE(SUM(p.amount), 0)
       FROM payments p
       WHERE p.customer_id = c.id AND p.status = 'completed') AS total_paid
  FROM customers c
`;

export async function GET(request: Request) {
  try {
    await requirePermission("customers:view");
    const { searchParams } = new URL(request.url);
    const search = str(searchParams.get("search"));
    const limit = Math.min(Number(searchParams.get("limit") ?? 200) || 200, 500);
    const offset = Math.max(Number(searchParams.get("offset") ?? 0) || 0, 0);

    const customers = await query(
      `${BASE_SELECT}
       WHERE ($1 = '' OR c.name ILIKE $2 OR c.email ILIKE $2 OR c.phone ILIKE $2 OR c.company ILIKE $2)
       ORDER BY c.name ASC
       LIMIT $3 OFFSET $4`,
      [search, `%${search}%`, limit, offset]
    );

    return json({ customers });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("customers:create");
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Customer name is required", 422);

    const customer = await queryOne(
      `INSERT INTO customers (name, email, phone, company, address, city, country, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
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
      ]
    );

    return json({ customer }, 201);
  } catch (error) {
    return handleError(error);
  }
}
