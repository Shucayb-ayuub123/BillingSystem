import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  try {
    await requirePermission("products:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Category name is required", 422);
    const category = await queryOne(
      "UPDATE categories SET name = $1, kind = $2 WHERE id = $3 RETURNING *",
      [name, body.kind === "service" ? "service" : "product", id]
    );
    if (!category) throw new ApiError("Category not found", 404);
    return json({ category });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requirePermission("products:delete");
    const { id } = await params;
    const deleted = await queryOne("DELETE FROM categories WHERE id = $1 RETURNING id", [id]);
    if (!deleted) throw new ApiError("Category not found", 404);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
