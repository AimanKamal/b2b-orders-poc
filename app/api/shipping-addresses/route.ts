import { authorized, json } from "@/server/order-http";

export function GET(request: Request) {
  return authorized(request, "customer", async identity => {
    const { db } = await import("@/server/db/client");
    return json(await db.shippingAddress.findMany({
      where: { customerId: identity.companyId },
      orderBy: [{ isPrimary: "desc" }, { address: "asc" }, { id: "asc" }],
    }));
  });
}
