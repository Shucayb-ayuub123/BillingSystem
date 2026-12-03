"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import InvoiceForm from "@/components/invoice-form";
import { Spinner } from "@/components/ui";

function NewInvoiceInner() {
  const params = useSearchParams();
  return <InvoiceForm preselectedCustomer={params.get("customer") ?? undefined} />;
}

export default function NewInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-brand-600">
          <Spinner className="h-8 w-8" />
        </div>
      }
    >
      <NewInvoiceInner />
    </Suspense>
  );
}
