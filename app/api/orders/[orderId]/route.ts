import { z } from "zod";
import { authorized, invalid, json, missing } from "@/server/order-http";

const params = z.object({ orderId: z.union([z.uuid(), z.string().regex(/^PO-\d{4}-\d{4,}$/)]) });

export function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  return authorized(request, "both", async identity => {
    const parsed = params.safeParse(await context.params);
    if (!parsed.success) return invalid();
    const { getOrder } = await import("@/server/services/order-store");
    const order = await getOrder(identity, parsed.data.orderId);
    return order ? json(order) : missing();
  });
}
