import { z } from "zod";
import { noStore } from "@/server/auth/authorization";
import { authorized, invalid, json, missing } from "@/server/order-http";

export function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  return authorized(request, "customer", async identity => {
    const id = z.uuid().safeParse((await context.params).orderId);
    if (!id.success) return invalid();

    const { generateOrderInvoice } = await import("@/server/services/order-invoice");
    const result = await generateOrderInvoice({ ...identity, role: "CUSTOMER" }, id.data);
    if (result === "missing") return missing();
    if (result === "conflict") return json({ error: "Invoice unavailable for this order status." }, 409);

    return new Response(result.bytes, { headers: {
      ...noStore,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
    } });
  });
}
