import { z } from "zod";
import { statusUpdateSchema } from "@/contracts/domain";
import { authorized, invalid, json, missing } from "@/server/order-http";

export function PATCH(request: Request, context: { params: Promise<{ orderId: string }> }) {
  return authorized(request, "supplier", async identity => {
    const id = z.uuid().safeParse((await context.params).orderId);
    if (!id.success) return invalid();
    const body = statusUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalid();

    const { updateOrderStatus } = await import("@/server/services/order-status");
    const result = await updateOrderStatus({ ...identity, role: "SUPPLIER" }, id.data, body.data.status);
    if (result === "missing") return missing();
    if (result === "conflict") return json({ error: "This status change is no longer allowed." }, 409);
    return json(result);
  });
}
