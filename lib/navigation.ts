import type { Role } from "@/contracts/domain";

export const roleNames: Record<Role, string> = {
  CUSTOMER: "Customer",
  SUPPLIER: "Supplier",
};

export const homeRoutes: Record<Role, string> = {
  CUSTOMER: "/customer/orders",
  SUPPLIER: "/supplier/orders",
};
