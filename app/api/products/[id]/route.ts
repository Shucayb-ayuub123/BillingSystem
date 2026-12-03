import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission("products:view");
    const { id } = await params;
    const product = await queryOne(
      `SELECT p.*, cat.name AS category_name
       FROM products p LEFT JOIN categories cat ON cat.id = p.category_id
       WHERE p.id = $1`,
      [id]
    );
    if (!product) throw new ApiError("Product not found", 404);
    return json({ product });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    await requirePermission("products:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Product name is required", 422);

    const product = await queryOne(
      `UPDATE products SET
        name = $1, sku = $2, description = $3, category_id = $4, kind = $5,
        price = $6, tax_rate = $7, unit = $8, is_active = $9, updated_at = now()
       WHERE id = $10
       RETURNING *`,
      [
        name,
        body.sku || null,
        body.description || null,
        body.category_id || null,
        body.kind === "service" ? "service" : "product",
        toNumber(body.price),
        toNumber(body.tax_rate),
        body.unit || "unit",
        body.is_active ?? true,
        id,
      ]
    );
    if (!product) throw new ApiError("Product not found", 404);
    return json({ product });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requirePermission("products:delete");
    const { id } = await params;
    const used = await queryOne<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM invoice_items WHERE product_id = $1",
      [id]
    );
    if ((used?.count ?? 0) > 0) {
      await queryOne("UPDATE products SET is_active = false, updated_at = now() WHERE id = $1 RETURNING id", [id]);
      return json({ ok: true, deactivated: true });
    }
    const deleted = await queryOne("DELETE FROM products WHERE id = $1 RETURNING id", [id]);
    if (!deleted) throw new ApiError("Product not found", 404);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
