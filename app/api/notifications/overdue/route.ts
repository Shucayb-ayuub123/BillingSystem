import { query } from "@/lib/db";
import { handleError, json, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { reminderEmail, sendEmail } from "@/lib/email";
import { formatDate, formatMoney } from "@/lib/utils";

export async function POST() {
  try {
    await requirePermission("invoices:update");
    const settings = await getSettings();

    const overdue = await query<{
      id: string;
      invoice_number: string;
      total: string;
      amount_paid: string;
      due_date: string | null;
      customer_name: string | null;
      customer_email: string | null;
    }>(
      `SELECT i.id, i.invoice_number, i.total, i.amount_paid, i.due_date,
              c.name AS customer_name, c.email AS customer_email
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.status NOT IN ('paid','cancelled','draft')
         AND i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE
         AND (i.total - i.amount_paid) > 0.009`
    );

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const inv of overdue) {
      if (!inv.customer_email) {
        skipped++;
        continue;
      }
      const balance = Number(inv.total) - Number(inv.amount_paid);
      const result = await sendEmail({
        to: inv.customer_email,
        subject: `Overdue reminder: invoice ${inv.invoice_number}`,
        type: "overdue_reminder",
        invoiceId: inv.id,
        html: reminderEmail({
          customerName: inv.customer_name ?? "Customer",
          companyName: settings.company_name,
          invoiceNumber: inv.invoice_number,
          balance: formatMoney(balance, settings.currency_symbol),
          dueDate: formatDate(inv.due_date),
        }),
      });
      if (result.ok) sent++;
      else if (result.skipped) skipped++;
      else failed++;
    }

    const staff = await query<{ email: string }>(
      "SELECT email FROM users WHERE role IN ('admin','manager') AND is_active = true"
    );
    let staffNotified = 0;
    if (overdue.length > 0) {
      const list = overdue
        .slice(0, 25)
        .map(
          (i) =>
            `<li>${i.invoice_number} — ${i.customer_name ?? "Customer"} — ${formatMoney(
              Number(i.total) - Number(i.amount_paid),
              settings.currency_symbol
            )} due ${formatDate(i.due_date)}</li>`
        )
        .join("");
      for (const member of staff) {
        const result = await sendEmail({
          to: member.email,
          subject: `${overdue.length} overdue invoice(s) need attention`,
          type: "overdue_staff_summary",
          html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto">
            <h2 style="color:#e11d48">Overdue invoices</h2>
            <p>${overdue.length} invoice(s) are past due as of ${formatDate(new Date())}.</p>
            <ul>${list}</ul>
          </div>`,
        });
        if (result.ok) staffNotified++;
      }
    }

    return json({
      ok: true,
      total: overdue.length,
      sent,
      skipped,
      failed,
      staffNotified,
    });
  } catch (error) {
    return handleError(error);
  }
}
