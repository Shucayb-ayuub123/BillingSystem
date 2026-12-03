import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  try {
    await requirePermission("expenses:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const description = String(body.description ?? "").trim();
    const amount = toNumber(body.amount);
    if (!description) throw new ApiError("Description is required", 422);
    if (amount <= 0) throw new ApiError("Amount must be greater than zero", 422);

    const expense = await queryOne(
      `UPDATE expenses SET category = $1, description = $2, amount = $3, expense_date = $4,
         payment_method = $5, vendor = $6, notes = $7, updated_at = now()
       WHERE id = $8 RETURNING *`,
      [
        body.category || "General",
        description,
        amount,
        body.expense_date || new Date().toISOString().slice(0, 10),
        body.payment_method || "cash",
        body.vendor || null,
        body.notes || null,
        id,
      ]
    );
    if (!expense) throw new ApiError("Expense not found", 404);
    return json({ expense });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requirePermission("expenses:delete");
    const { id } = await params;
    const deleted = await queryOne("DELETE FROM expenses WHERE id = $1 RETURNING id", [id]);
    if (!deleted) throw new ApiError("Expense not found", 404);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
