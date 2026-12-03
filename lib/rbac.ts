export type Role = "admin" | "manager" | "cashier" | "accountant";

export const ROLES: Role[] = ["admin", "manager", "cashier", "accountant"];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  manager: "Manager",
  cashier: "Cashier",
  accountant: "Accountant",
};

// Permission keys are "resource:action". "*" grants everything.
const PERMISSIONS: Record<Role, string[]> = {
  admin: ["*"],
  manager: [
    "dashboard:view",
    "customers:*",
    "products:*",
    "invoices:*",
    "payments:*",
    "reports:*",
    "expenses:view",
    "settings:view",
  ],
  cashier: [
    "dashboard:view",
    "customers:view",
    "customers:create",
    "products:view",
    "invoices:view",
    "invoices:create",
    "invoices:update",
    "payments:view",
    "payments:create",
  ],
  accountant: [
    "dashboard:view",
    "customers:view",
    "products:view",
    "invoices:view",
    "payments:*",
    "expenses:*",
    "reports:*",
    "settings:view",
  ],
};

export function can(role: Role | undefined | null, permission: string): boolean {
  if (!role) return false;
  const granted = PERMISSIONS[role] ?? [];
  if (granted.includes("*")) return true;
  if (granted.includes(permission)) return true;
  const [resource] = permission.split(":");
  return granted.includes(`${resource}:*`);
}

export type NavItem = {
  label: string;
  href: string;
  permission: string;
  icon: string;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", permission: "dashboard:view", icon: "LayoutDashboard" },
  { label: "Customers", href: "/customers", permission: "customers:view", icon: "Users" },
  { label: "Products", href: "/products", permission: "products:view", icon: "Package" },
  { label: "Invoices", href: "/invoices", permission: "invoices:view", icon: "FileText" },
  { label: "Payments", href: "/payments", permission: "payments:view", icon: "CreditCard" },
  { label: "Expenses", href: "/expenses", permission: "expenses:view", icon: "Receipt" },
  { label: "Reports", href: "/reports", permission: "reports:view", icon: "BarChart3" },
  { label: "Users", href: "/users", permission: "users:view", icon: "ShieldCheck" },
  { label: "Settings", href: "/settings", permission: "settings:view", icon: "Settings" },
];

export function navFor(role: Role | undefined | null): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.permission));
}
