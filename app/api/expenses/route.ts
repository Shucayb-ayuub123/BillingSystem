import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, toNumber } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    await requirePermission("expenses:view");
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const category = (searchParams.get("category") ?? "").trim();
    const from = (searchParams.get("from") ?? "").trim();
    const to = (searchParams.get("to") ?? "").trim();

    const expenses = await query(
      `SELECT e.*, u.name AS created_by_name
       FROM expenses e LEFT JOIN users u ON u.id = e.created_by
       WHERE ($1 = '' OR e.description ILIKE $2 OR e.vendor ILIKE $2)
         AND ($3 = '' OR e.category = $3)
         AND ($4 = '' OR e.expense_date >= $4::date)
         AND ($5 = '' OR e.expense_date <= $5::date)
       ORDER BY e.expense_date DESC, e.created_at DESC
       LIMIT 1000`,
      [search, `%${search}%`, category, from, to]
    );

    const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
    return json({ expenses, total });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("expenses:create");
    const body = await request.json().catch(() => ({}));
    const description = String(body.description ?? "").trim();
    const amount = toNumber(body.amount);
    if (!description) throw new ApiError("Description is required", 422);
    if (amount <= 0) throw new ApiError("Amount must be greater than zero", 422);

    const expense = await queryOne(
      `INSERT INTO expenses (category, description, amount, expense_date, payment_method, vendor, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        body.category || "General",
        description,
        amount,
        body.expense_date || new Date().toISOString().slice(0, 10),
        body.payment_method || "cash",
        body.vendor || null,
        body.notes || null,
        session.id,
      ]
    );
    return json({ expense }, 201);
  } catch (error) {
    return handleError(error);
  }
}
