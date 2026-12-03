import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    await requirePermission("products:view");
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const kind = (searchParams.get("kind") ?? "").trim();
    const active = (searchParams.get("active") ?? "").trim();

    const products = await query(
      `SELECT p.*, cat.name AS category_name
       FROM products p
       LEFT JOIN categories cat ON cat.id = p.category_id
       WHERE ($1 = '' OR p.name ILIKE $2 OR p.sku ILIKE $2 OR p.description ILIKE $2)
         AND ($3 = '' OR p.kind = $3)
         AND ($4 = '' OR p.is_active = ($4 = 'true'))
       ORDER BY p.name ASC`,
      [search, `%${search}%`, kind, active]
    );
    return json({ products });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("products:create");
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Product name is required", 422);

    const kind = body.kind === "service" ? "service" : "product";
    const product = await queryOne(
      `INSERT INTO products (name, sku, description, category_id, kind, price, tax_rate, unit, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        name,
        body.sku || null,
        body.description || null,
        body.category_id || null,
        kind,
        toNumber(body.price),
        toNumber(body.tax_rate),
        body.unit || "unit",
        body.is_active ?? true,
      ]
    );
    return json({ product }, 201);
  } catch (error) {
    return handleError(error);
  }
}
