import { queryOne } from "./db";

/**
 * Recalculates amount_paid and status for an invoice based on its completed payments.
 * Returns the updated invoice row.
 */
export async function refreshInvoiceStatus(invoiceId: string) {
  return queryOne(
    `UPDATE invoices i SET
       amount_paid = pay.paid,
       status = CASE
         WHEN i.status = 'cancelled' THEN 'cancelled'
         WHEN i.total > 0 AND pay.paid >= i.total - 0.009 THEN 'paid'
         WHEN pay.paid > 0 THEN 'partially_paid'
         WHEN i.status IN ('paid','partially_paid','overdue') THEN
           CASE WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE THEN 'overdue' ELSE 'pending' END
         ELSE i.status
       END,
       updated_at = now()
     FROM (
       SELECT COALESCE(SUM(amount), 0) AS paid
       FROM payments WHERE invoice_id = $1 AND status = 'completed'
     ) pay
     WHERE i.id = $1
     RETURNING i.*`,
    [invoiceId]
  );
}
