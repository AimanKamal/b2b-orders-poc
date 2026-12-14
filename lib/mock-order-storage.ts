import { z } from "zod";
import { orderStatusSchema, roleSchema } from "@/contracts/domain";
import type { PurchaseOrderInput } from "@/contracts/order-creation";
import orders from "@/data/orders.json";
import items from "@/data/order-items.json";
import history from "@/data/order-status-history.json";
import type { MockAccount } from "./mock-accounts";
import { buildOrder } from "./order-creation";

const key = "b2b-orders.purchases.v1";
const money = z.string().regex(/^\d+\.\d{2}$/);
const eventFields = { status: orderStatusSchema, createdAt: z.iso.datetime() };
const purchases = z.array(z.object({
  order: z.object({
    id: z.uuid(), orderNumber: z.string().regex(/^PO-\d{4}-\d{4,}$/),
    customerId: z.uuid(), supplierId: z.uuid(), customerNameSnapshot: z.string(),
    shippingAddressId: z.uuid(), shippingAddressSnapshot: z.string(),
    ...eventFields, totalAmount: money,
  }),
  items: z.array(z.object({
    id: z.uuid(), orderId: z.uuid(), productId: z.uuid(), productNameSnapshot: z.string(),
    unitPriceSnapshot: money, quantity: z.int().positive(), lineTotal: money,
  })).min(1),
  history: z.array(z.object({
    id: z.uuid(), orderId: z.uuid(), ...eventFields, actorRole: roleSchema,
  })).min(1),
}).refine(({ order, items, history }) =>
  [...items, ...history].every((record) => record.orderId === order.id)
));

function readPurchases() {
  const raw = window.localStorage.getItem(key);
  return raw === null ? [] : purchases.parse(JSON.parse(raw));
}

export function orderCollection() {
  const seed = { orders, items, history };
  if (typeof window === "undefined") return seed;
  try {
    const local = readPurchases();
    return {
      orders: orders.concat(local.map((entry) => entry.order)),
      items: items.concat(local.flatMap((entry) => entry.items)),
      history: history.concat(local.flatMap((entry) => entry.history)),
    };
  } catch {
    return seed;
  }
}

export function createPurchase(account: MockAccount, input: PurchaseOrderInput) {
  let local;
  try {
    local = readPurchases();
  } catch {
    // Never overwrite unreadable purchases with a new empty collection.
    throw new Error("Cannot read saved orders. Check browser storage before submitting.");
  }
  const numbers = [...orders, ...local.map(({ order }) => order)].map((order) => order.orderNumber);
  const purchase = buildOrder(account, input, numbers);
  try {
    window.localStorage.setItem(key, JSON.stringify([...local, purchase]));
  } catch {
    throw new Error("Order not saved. Check browser storage permissions and available space, then retry.");
  }
  return purchase.order.orderNumber;
}
