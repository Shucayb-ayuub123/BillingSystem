"use client";

import { createContext, useContext } from "react";
import type { Role } from "@/lib/rbac";

type CurrencyContextValue = {
  symbol: string;
  currency: string;
  companyName: string;
  role: Role;
};

const CurrencyContext = createContext<CurrencyContextValue>({
  symbol: "$",
  currency: "USD",
  companyName: "My Company",
  role: "cashier",
});

export function CurrencyProvider({
  value,
  children,
}: {
  value: CurrencyContextValue;
  children: React.ReactNode;
}) {
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
