import type { Role } from "@/contracts/domain";

export type MockAccount = { id: string; name: string; role: Role };

export const accounts: MockAccount[] = [
  { id: "fern", name: "Fern & Finch Retail", role: "CUSTOMER" },
  { id: "cove", name: "Copper Cove Grocers", role: "CUSTOMER" },
  { id: "larch", name: "Larch Lane Market", role: "CUSTOMER" },
  { id: "harbor", name: "Blue Harbor Wholesale", role: "SUPPLIER" },
];

export const roleNames: Record<Role, string> = {
  CUSTOMER: "Customer",
  SUPPLIER: "Supplier",
};

export const homeRoutes: Record<Role, string> = {
  CUSTOMER: "/customer/orders",
  SUPPLIER: "/supplier/orders",
};
