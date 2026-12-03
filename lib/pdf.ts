import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type PdfSettings = {
  company_name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  tax_id?: string | null;
  currency_symbol: string;
};

type PdfInvoice = {
  invoice_number: string;
  issue_date: string;
  due_date?: string | null;
  status: string;
  subtotal: string | number;
  discount_amount: string | number;
  tax_amount: string | number;
  total: string | number;
  amount_paid: string | number;
  notes?: string | null;
  terms?: string | null;
  customer_name?: string | null;
  customer_company?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  customer_country?: string | null;
};

type PdfItem = {
  description: string;
  quantity: string | number;
  unit_price: string | number;
  tax_rate: string | number;
  line_total: string | number;
};

const money = (v: string | number, symbol: string) =>
  `${symbol}${Number(v ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDate = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "—";

function header(doc: jsPDF, settings: PdfSettings, title: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 8, "F");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(settings.company_name || "Company", 14, 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const lines = [
    settings.address,
    [settings.phone, settings.email].filter(Boolean).join(" · "),
    settings.website,
    settings.tax_id ? `Tax ID: ${settings.tax_id}` : null,
  ].filter(Boolean) as string[];
  lines.forEach((line, i) => doc.text(line, 14, 31 + i * 5));

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(79, 70, 229);
  doc.text(title, pageWidth - 14, 26, { align: "right" });
  return { pageWidth, top: 31 + Math.max(lines.length, 1) * 5 + 6 };
}

export function downloadInvoicePdf(
  invoice: PdfInvoice,
  items: PdfItem[],
  settings: PdfSettings
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const { pageWidth, top } = header(doc, settings, "INVOICE");

  const metaY = top + 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("Billed To", 14, metaY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const billLines = [
    invoice.customer_name || "Customer",
    invoice.customer_company,
    invoice.customer_email,
    invoice.customer_address,
    [invoice.customer_city, invoice.customer_country].filter(Boolean).join(", "),
  ].filter(Boolean) as string[];
  billLines.forEach((line, i) => doc.text(String(line), 14, metaY + 6 + i * 5));

  const rightX = pageWidth - 14;
  const meta = [
    ["Invoice No.", invoice.invoice_number],
    ["Issue Date", fmtDate(invoice.issue_date)],
    ["Due Date", fmtDate(invoice.due_date)],
    ["Status", invoice.status.replace("_", " ").toUpperCase()],
  ];
  let ry = metaY;
  meta.forEach(([label, value]) => {
    doc.setTextColor(100, 116, 139);
    doc.text(label, rightX - 62, ry);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.text(String(value), rightX, ry, { align: "right" });
    doc.setFont("helvetica", "normal");
    ry += 6;
  });

  const tableTop = Math.max(metaY + 6 + billLines.length * 5, ry) + 6;
  autoTable(doc, {
    startY: tableTop,
    head: [["Description", "Qty", "Unit Price", "Tax %", "Amount"]],
    body: items.map((it) => [
      it.description,
      Number(it.quantity).toString(),
      money(it.unit_price, settings.currency_symbol),
      `${Number(it.tax_rate)}%`,
      money(it.line_total, settings.currency_symbol),
    ]),
    theme: "striped",
    headStyles: { fillColor: [79, 70, 229], fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [51, 65, 85] },
    columnStyles: {
      0: { cellWidth: 80 },
      1: { halign: "center" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const balance = Number(invoice.total) - Number(invoice.amount_paid);
  const totals = [
    ["Subtotal", money(invoice.subtotal, settings.currency_symbol)],
    ["Discount", `- ${money(invoice.discount_amount, settings.currency_symbol)}`],
    ["Tax", money(invoice.tax_amount, settings.currency_symbol)],
    ["Total", money(invoice.total, settings.currency_symbol)],
    ["Amount Paid", money(invoice.amount_paid, settings.currency_symbol)],
    ["Balance Due", money(balance, settings.currency_symbol)],
  ];
  let ty = finalY;
  totals.forEach(([label, value], idx) => {
    const isTotal = label === "Total";
    const isBalance = label === "Balance Due";
    if (typeof doc.setFont === "function") doc.setFont("helvetica", isTotal || isBalance ? "bold" : "normal");
    doc.setFontSize(isTotal || isBalance ? 10 : 9);
    doc.setTextColor(isBalance ? 220 : 71, isBalance ? 38 : 85, isBalance ? 38 : 105);
    doc.text(label, pageWidth - 80, ty);
    doc.setTextColor(15, 23, 42);
    doc.text(String(value), pageWidth - 14, ty, { align: "right" });
    ty += isTotal ? 7 : 6;
  });

  let noteY = finalY;
  if (invoice.notes || invoice.terms) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    if (invoice.notes) {
      doc.text("Notes", 14, noteY);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text(doc.splitTextToSize(invoice.notes, 90), 14, noteY + 5);
      noteY += 5 + doc.splitTextToSize(invoice.notes, 90).length * 4.5 + 3;
    }
    if (invoice.terms) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text("Terms", 14, noteY);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text(doc.splitTextToSize(invoice.terms, 90), 14, noteY + 5);
    }
  }

  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated by ${settings.company_name} Billing System`,
    pageWidth / 2,
    pageHeight - 11,
    { align: "center" }
  );

  doc.save(`${invoice.invoice_number}.pdf`);
}

export function downloadReceiptPdf(
  payment: {
    id: string;
    amount: string | number;
    method: string;
    reference?: string | null;
    paid_at: string;
    status: string;
  },
  invoice: { invoice_number: string; total: string | number; amount_paid: string | number; customer_name?: string | null },
  settings: PdfSettings
) {
  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 6, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.company_name || "Company", 12, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text([settings.phone, settings.email].filter(Boolean).join(" · ") || "", 12, 23);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(79, 70, 229);
  doc.text("PAYMENT RECEIPT", pageWidth - 12, 18, { align: "right" });

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  const rows: [string, string][] = [
    ["Receipt No.", `RCPT-${payment.id.slice(0, 8).toUpperCase()}`],
    ["Date", fmtDate(payment.paid_at)],
    ["Customer", invoice.customer_name || "—"],
    ["Invoice", invoice.invoice_number],
    ["Payment Method", payment.method.replace("_", " ")],
    ["Reference", payment.reference || "—"],
    ["Status", payment.status.toUpperCase()],
  ];
  let y = 36;
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(label, 12, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(String(value), pageWidth - 12, y, { align: "right" });
    y += 7;
  });

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(12, y + 2, pageWidth - 24, 22, 2, 2, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text("Amount Paid", 16, y + 10);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(5, 150, 105);
  doc.text(money(payment.amount, settings.currency_symbol), pageWidth - 16, y + 12, { align: "right" });

  const balance = Number(invoice.total) - Number(invoice.amount_paid);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Remaining balance: ${money(balance, settings.currency_symbol)}`, 12, y + 34);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text("Thank you for your payment.", pageWidth / 2, y + 46, { align: "center" });

  doc.save(`Receipt-${invoice.invoice_number}.pdf`);
}

export function downloadReportPdf(
  title: string,
  summary: { label: string; value: string }[],
  head: string[],
  rows: (string | number)[][],
  settings: PdfSettings
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const { pageWidth } = header(doc, settings, title.toUpperCase());

  let y = 40;
  doc.setFontSize(9);
  summary.forEach((item, i) => {
    const x = 14 + (i % 3) * 62;
    if (i > 0 && i % 3 === 0) y += 12;
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, x, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(item.value, x, y + 5);
    doc.setFont("helvetica", "normal");
  });

  autoTable(doc, {
    startY: y + 12,
    head: [head],
    body: rows.map((r) => r.map(String)),
    theme: "striped",
    headStyles: { fillColor: [79, 70, 229], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`${title.replace(/\s+/g, "-")}.pdf`);
}
