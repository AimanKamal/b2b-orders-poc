import { orderCollection } from "./mock-order-storage";
import { customerFor } from "./order-creation";
import { orderStatusSchema } from "@/contracts/domain";
import type { OrderRow } from "@/contracts/order-list";
import type { MockAccount } from "./mock-accounts";

// Demo visibility only. The backend must enforce ownership before sending data.
export function customerOrders(account: MockAccount | null | undefined) {
  const customer = customerFor(account);
  if (!customer) return [];
  const { orders, items } = orderCollection();
  const quantities = new Map<string, number>();
  for (const item of items) {
    quantities.set(item.orderId, (quantities.get(item.orderId) ?? 0) + item.quantity);
  }
  return orders.filter((order) => order.customerId === customer.id).map((order): OrderRow => ({
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerNameSnapshot,
    createdAt: order.createdAt,
    totalQuantity: quantities.get(order.id) ?? 0,
    totalAmount: order.totalAmount,
    status: orderStatusSchema.parse(order.status),
  }));
}

export function findOrder(rows: OrderRow[], number: string) {
  return rows.find((row) => row.orderNumber === number.trim().toUpperCase());
}
