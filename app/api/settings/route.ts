import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, requirePermission, requireUser, toNumber } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export async function GET() {
  try {
    await requireUser();
    const settings = await getSettings();
    return json({ settings });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request) {
  try {
    await requirePermission("settings:update");
    const body = await request.json().catch(() => ({}));
    const company_name = String(body.company_name ?? "").trim();
    if (!company_name) throw new ApiError("Company name is required", 422);

    const methods = Array.isArray(body.payment_methods)
      ? body.payment_methods.filter((m: unknown) => typeof m === "string")
      : ["cash", "bank_transfer", "mobile_money"];

    const settings = await queryOne(
      `UPDATE settings SET
        company_name = $1, logo_url = $2, address = $3, phone = $4, email = $5,
        website = $6, tax_id = $7, currency = $8, currency_symbol = $9,
        default_tax_rate = $10, invoice_prefix = $11, next_invoice_number = $12,
        overdue_days = $13, payment_methods = $14::jsonb, email_from = $15, updated_at = now()
       WHERE id = 1
       RETURNING *`,
      [
        company_name,
        body.logo_url || null,
        body.address || null,
        body.phone || null,
        body.email || null,
        body.website || null,
        body.tax_id || null,
        body.currency || "USD",
        body.currency_symbol || "$",
        toNumber(body.default_tax_rate),
        body.invoice_prefix || "INV",
        Math.max(1, toNumber(body.next_invoice_number, 1)),
        Math.max(0, toNumber(body.overdue_days, 30)),
        JSON.stringify(methods.length ? methods : ["cash", "bank_transfer", "mobile_money"]),
        body.email_from || null,
      ]
    );

    return json({ settings });
  } catch (error) {
    return handleError(error);
  }
}
