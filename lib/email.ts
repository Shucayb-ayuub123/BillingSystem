import { Resend } from "resend";
import { query } from "./db";

type SendArgs = {
  to: string;
  subject: string;
  html: string;
  type: string;
  invoiceId?: string | null;
};

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM || "Billing System <onboarding@resend.dev>";

export async function sendEmail({ to, subject, html, type, invoiceId }: SendArgs) {
  if (!to) return { ok: false, skipped: true, error: "No recipient email" };

  if (!apiKey) {
    console.warn(`[email skipped] RESEND_API_KEY not set. Would send "${subject}" to ${to}`);
    await logNotification({ type, recipient: to, subject, status: "skipped", error: "RESEND_API_KEY not configured", invoiceId });
    return { ok: false, skipped: true };
  }

  try {
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({ from, to, subject, html });
    if (result.error) {
      await logNotification({ type, recipient: to, subject, status: "failed", error: result.error.message, invoiceId });
      return { ok: false, error: result.error.message };
    }
    await logNotification({ type, recipient: to, subject, status: "sent", error: null, invoiceId });
    return { ok: true, id: result.data?.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await logNotification({ type, recipient: to, subject, status: "failed", error: message, invoiceId });
    return { ok: false, error: message };
  }
}

async function logNotification(args: {
  type: string;
  recipient: string;
  subject: string;
  status: string;
  error: string | null;
  invoiceId?: string | null;
}) {
  try {
    await query(
      `INSERT INTO notifications (type, recipient, subject, status, error, invoice_id)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [args.type, args.recipient, args.subject, args.status, args.error, args.invoiceId ?? null]
    );
  } catch (e) {
    console.error("[notification log failed]", e);
  }
}

const wrap = (title: string, body: string) => `
  <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
    <h2 style="color:#4f46e5;margin:0 0 16px">${title}</h2>
    ${body}
    <p style="margin-top:32px;font-size:12px;color:#64748b">
      This message was sent by your billing system. Please do not reply directly.
    </p>
  </div>`;

export function invoiceEmail(opts: {
  customerName: string;
  companyName: string;
  invoiceNumber: string;
  total: string;
  dueDate: string;
}) {
  return wrap(
    `Invoice ${opts.invoiceNumber}`,
    `<p>Dear ${opts.customerName},</p>
     <p>A new invoice <strong>${opts.invoiceNumber}</strong> has been issued to you by ${opts.companyName}.</p>
     <table style="width:100%;border-collapse:collapse;margin:16px 0">
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Amount Due</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right"><strong>${opts.total}</strong></td></tr>
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Due Date</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${opts.dueDate}</td></tr>
     </table>
     <p>Please log in to your account to view and pay this invoice.</p>`
  );
}

export function paymentEmail(opts: {
  customerName: string;
  companyName: string;
  invoiceNumber: string;
  amount: string;
  method: string;
}) {
  return wrap(
    "Payment Received",
    `<p>Dear ${opts.customerName},</p>
     <p>We have received your payment. Thank you!</p>
     <table style="width:100%;border-collapse:collapse;margin:16px 0">
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Invoice</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${opts.invoiceNumber}</td></tr>
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Amount</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right"><strong>${opts.amount}</strong></td></tr>
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Method</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${opts.method}</td></tr>
     </table>`
  );
}

export function reminderEmail(opts: {
  customerName: string;
  companyName: string;
  invoiceNumber: string;
  balance: string;
  dueDate: string;
}) {
  return wrap(
    "Payment Reminder",
    `<p>Dear ${opts.customerName},</p>
     <p>This is a friendly reminder that invoice <strong>${opts.invoiceNumber}</strong> has an outstanding balance.</p>
     <table style="width:100%;border-collapse:collapse;margin:16px 0">
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Outstanding Balance</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right"><strong>${opts.balance}</strong></td></tr>
       <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">Due Date</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${opts.dueDate}</td></tr>
     </table>
     <p>If you have already paid, please disregard this notice.</p>`
  );
}
