import supplier from "@/data/supplier.json";
import { roleSchema } from "@/contracts/domain";
import { orderCollection } from "./mock-order-storage";
import { customerFor } from "./order-creation";
import { orderStatusSchema } from "@/contracts/domain";
import type { OrderRow } from "@/contracts/order-list";
import type { MockAccount } from "./mock-accounts";

// Demo visibility only. The backend must enforce ownership before sending data.
export function customerOrders(account: MockAccount | null | undefined) {
  return account?.role === "CUSTOMER" ? workspaceOrders(account) : [];
}

type Order = ReturnType<typeof orderCollection>["orders"][number];

function visible(account: MockAccount | null | undefined, order: Order) {
  return account?.role === "SUPPLIER"
    ? account.id === supplier.accountId && order.supplierId === supplier.id
    : customerFor(account)?.id === order.customerId;
}

export function workspaceOrders(account: MockAccount | null | undefined) {
  const { orders, items } = orderCollection();
  const quantities = new Map<string, number>();
  for (const item of items) {
    quantities.set(item.orderId, (quantities.get(item.orderId) ?? 0) + item.quantity);
  }
  return orders.filter((order) => visible(account, order)).map((order): OrderRow => ({
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerNameSnapshot,
    createdAt: order.createdAt,
    totalQuantity: quantities.get(order.id) ?? 0,
    totalAmount: order.totalAmount,
    status: orderStatusSchema.parse(order.status),
  }));
}

export function findOrder<T extends { orderNumber: string }>(rows: T[], number: string) {
  return rows.find((row) => row.orderNumber === number.trim().toUpperCase());
}

export function orderDetails(account: MockAccount | null | undefined, number: string) {
  const collection = orderCollection();
  const order = findOrder(collection.orders, number);
  if (!order || !visible(account, order)) return;
  return {
    ...order, status: orderStatusSchema.parse(order.status),
    unavailable: "unavailable" in collection,
    items: collection.items.filter(item => item.orderId === order.id),
    history: collection.history.filter(event => event.orderId === order.id)
      .map(event => ({ ...event, status: orderStatusSchema.parse(event.status), actorRole: roleSchema.parse(event.actorRole) }))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
  };
}

export type OrderDetails = NonNullable<ReturnType<typeof orderDetails>>;
