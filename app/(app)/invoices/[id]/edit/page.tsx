"use client";

import { useParams } from "next/navigation";
import InvoiceForm from "@/components/invoice-form";

export default function EditInvoicePage() {
  const params = useParams<{ id: string }>();
  return <InvoiceForm invoiceId={params.id} />;
}
