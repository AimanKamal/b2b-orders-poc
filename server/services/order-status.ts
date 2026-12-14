import "server-only";
import type { Identity } from "@/contracts/auth";
import type { OrderStatus } from "@/contracts/domain";
import { nextStatuses } from "@/lib/order-lifecycle";
import { db } from "@/server/db/client";
import { getOrder } from "./order-store";

type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

export async function updateOrderStatus(
  supplier: Identity & { role: "SUPPLIER" },
  orderId: string,
  status: OrderStatus,
): Promise<OrderDetail | "missing" | "conflict"> {
  const where = { id: orderId, supplierId: supplier.companyId };
  return db.$transaction(async tx => {
    const current = await tx.order.findFirst({ where, select: { status: true } });
    if (!current) return "missing" as const;
    if (!nextStatuses(current.status).includes(status)) return "conflict" as const;

    const { count } = await tx.order.updateMany({
      where: { ...where, status: current.status },
      data: { status },
    });
    if (count === 0) return "conflict" as const;
    if (count !== 1) throw new Error("Unexpected order update count");

    await tx.orderStatusHistory.create({
      data: { orderId, status, actorRole: "SUPPLIER", createdAt: new Date() },
    });
    const detail = await getOrder(supplier, orderId, tx);
    if (!detail) throw new Error("Updated order unavailable");
    return detail;
  }, { isolationLevel: "ReadCommitted" });
}
