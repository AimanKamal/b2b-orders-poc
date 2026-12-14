import "server-only";
import { identitySchema, type Identity } from "@/contracts/auth";

export async function resolveAccount(accountId: string): Promise<Identity | null> {
  // Keep client initialization inside the route error boundary.
  const { db } = await import("@/server/db/client");
  const where = { accountId };
  const [customer, supplier] = await db.$transaction([
    db.customer.findUnique({ where }),
    db.supplier.findUnique({ where }),
  ], { isolationLevel: "RepeatableRead" });

  const company = customer ?? supplier;
  if (!company || (customer && supplier)) return null;
  return identitySchema.parse({
    accountId: company.accountId,
    role: customer ? "CUSTOMER" : "SUPPLIER",
    companyId: company.id,
    companyName: company.name,
  });
}
