import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import AppShell from "@/components/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const settings = await getSettings();

  return (
    <AppShell
      user={{ id: session.id, name: session.name, email: session.email, role: session.role }}
      currencySymbol={settings.currency_symbol}
      currency={settings.currency}
      companyName={settings.company_name}
    >
      {children}
    </AppShell>
  );
}
