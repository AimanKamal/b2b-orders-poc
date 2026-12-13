import customers from "@/data/customers.json";
import supplier from "@/data/supplier.json";
import type { Role } from "@/contracts/domain";

export type MockAccount = { id: string; name: string; role: Role };

export const accounts: MockAccount[] = [
  ...customers.map(({ accountId, name }): MockAccount => ({
    id: accountId, name, role: "CUSTOMER",
  })),
  { id: supplier.accountId, name: supplier.name, role: "SUPPLIER" },
];

export const roleNames: Record<Role, string> = {
  CUSTOMER: "Customer",
  SUPPLIER: "Supplier",
};

export const homeRoutes: Record<Role, string> = {
  CUSTOMER: "/customer/orders",
  SUPPLIER: "/supplier/orders",
};
