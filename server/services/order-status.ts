import "server-only";
import type { Identity } from "@/contracts/auth";
import type { OrderStatus } from "@/contracts/domain";
import type { getOrder } from "./order-store";

type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

export async function updateOrderStatus(
  supplier: Identity & { role: "SUPPLIER" },
  orderId: string,
  status: OrderStatus,
): Promise<OrderDetail | "missing" | "conflict"> {
  void supplier;
  void orderId;
  void status;
  throw new Error("Not implemented");
}
