import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";

export async function GET() {
  try {
    await requirePermission("products:view");
    const categories = await query(
      `SELECT c.*, (SELECT COUNT(*)::int FROM products p WHERE p.category_id = c.id) AS product_count
       FROM categories c ORDER BY c.kind, c.name`
    );
    return json({ categories });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("products:create");
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Category name is required", 422);
    const kind = body.kind === "service" ? "service" : "product";

    const existing = await queryOne(
      "SELECT id FROM categories WHERE lower(name) = lower($1) AND kind = $2",
      [name, kind]
    );
    if (existing) throw new ApiError("This category already exists", 409);

    const category = await queryOne(
      "INSERT INTO categories (name, kind) VALUES ($1,$2) RETURNING *",
      [name, kind]
    );
    return json({ category }, 201);
  } catch (error) {
    return handleError(error);
  }
}
