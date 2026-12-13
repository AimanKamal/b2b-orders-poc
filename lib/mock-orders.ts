import customers from "@/data/customers.json";
import orders from "@/data/orders.json";
import items from "@/data/order-items.json";
import { orderStatusSchema } from "@/contracts/domain";
import type { OrderRow } from "@/contracts/order-list";
import type { MockAccount } from "./mock-accounts";

const quantities = new Map<string, number>();
for (const item of items) {
  quantities.set(item.orderId, (quantities.get(item.orderId) ?? 0) + item.quantity);
}

function compose(order: (typeof orders)[number]): OrderRow {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerNameSnapshot,
    createdAt: order.createdAt,
    totalQuantity: quantities.get(order.id) ?? 0,
    totalAmount: order.totalAmount,
    status: orderStatusSchema.parse(order.status),
  };
}

// Demo visibility only. The backend must enforce ownership before sending data.
export function customerOrders(account: MockAccount | null | undefined) {
  if (account?.role !== "CUSTOMER") return [];
  const customer = customers.find((entry) => entry.accountId === account.id);
  return orders.filter((order) => order.customerId === customer?.id).map(compose);
}

export function findOrder(rows: OrderRow[], number: string) {
  return rows.find((row) => row.orderNumber === number.trim().toUpperCase());
}
