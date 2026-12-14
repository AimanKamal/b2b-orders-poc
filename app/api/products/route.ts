import { authorized, json } from "@/server/order-http";

export function GET(request: Request) {
  return authorized(request, "customer", async () => {
    const { db } = await import("@/server/db/client");
    const products = await db.product.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
    return json(products.map(product => ({ ...product, unitPrice: product.unitPrice.toFixed(2) })));
  });
}
