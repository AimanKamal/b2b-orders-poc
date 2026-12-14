import { z } from "zod";
import { orderStatusSchema } from "@/contracts/domain";
import { purchaseOrderSchema } from "@/contracts/order-creation";
import { authorized, invalid, json, missing } from "@/server/order-http";

const date = z.iso.date().refine(value => !value.startsWith("0000"));
const query = z.strictObject({
  q: z.string().refine(value => !value.includes("\0")).default(""),
  status: orderStatusSchema.optional(),
  start: date.default(""),
  end: date.default(""),
  page: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int()).default(1),
}).refine(({ start, end }) => !start || !end || start <= end);

export function GET(request: Request) {
  return authorized(request, "both", async identity => {
    const params = new URL(request.url).searchParams;
    if (new Set(params.keys()).size !== params.size) return invalid();
    const parsed = query.safeParse(Object.fromEntries(params));
    if (!parsed.success) return invalid();
    const { listOrders } = await import("@/server/services/order-store");
    return json(await listOrders(identity, parsed.data));
  });
}

export function POST(request: Request) {
  return authorized(request, "customer", async identity => {
    const parsed = purchaseOrderSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return invalid();
    const { createOrder } = await import("@/server/services/order-store");
    const result = await createOrder(identity.companyId, parsed.data);
    if (result === "missing-address") return missing();
    if (result === "missing-product") return invalid();
    return json(result, 201);
  });
}
