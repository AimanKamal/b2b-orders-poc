import { z } from "zod";
import { nextStatuses } from "./order-lifecycle";
import { readAccount } from "./mock-session";
import supplier from "@/data/supplier.json";
import { orderStatusSchema, roleSchema, statusUpdateSchema } from "@/contracts/domain";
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

const ledger = z.strictObject({
  purchases,
  updates: z.array(z.strictObject({
    id: z.uuid(), orderId: z.uuid(), ...eventFields, actorRole: z.literal("SUPPLIER"),
  })),
});

// Original v1 arrays remain readable. Each supplier event doubles as the status overlay.
function readLedger() {
  try {
    const raw = window.localStorage.getItem(key);
    const data = raw === null ? [] : JSON.parse(raw);
    const local = ledger.parse(Array.isArray(data) ? { purchases: data, updates: [] } : data);
    const combined = orders.concat(local.purchases.map(entry => entry.order));
    const current = new Map(combined.map(order => [order.id, order]));
    const numbers = combined.map(order => order.orderNumber);
    if (current.size !== combined.length || new Set(numbers).size !== combined.length) throw new Error();
    for (const event of local.updates) {
      const order = current.get(event.orderId);
      if (!order || order.supplierId !== supplier.id ||
          !nextStatuses(orderStatusSchema.parse(order.status)).includes(event.status)) throw new Error();
      current.set(order.id, { ...order, status: event.status });
    }
    return { local, currentOrders: Array.from(current.values()), numbers };
  } catch {
    throw new Error("Cannot read saved orders. Check browser storage before submitting.");
  }
}

function save(local: z.input<typeof ledger>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(local));
  } catch {
    throw new Error("Order not saved. Check browser storage permissions and available space, then retry.");
  }
}

export function orderCollection() {
  const seed = { orders, items, history };
  if (typeof window === "undefined") return seed;
  try {
    const { local, currentOrders } = readLedger();
    return {
      orders: currentOrders,
      items: items.concat(local.purchases.flatMap(entry => entry.items)),
      history: history.concat(local.purchases.flatMap(entry => entry.history), local.updates),
    };
  } catch {
    return { ...seed, unavailable: true };
  }
}

export function createPurchase(account: MockAccount, input: PurchaseOrderInput) {
  const { local, numbers } = readLedger();
  const purchase = buildOrder(account, input, numbers);
  local.purchases.push(purchases.element.parse(purchase));
  save(local);
  return purchase.order.orderNumber;
}

export function updateOrderStatus(number: string, input: unknown) {
  const account = readAccount();
  if (account?.role !== "SUPPLIER" || account.id !== supplier.accountId) {
    throw new Error("Sign in as the assigned supplier.");
  }
  const { local, currentOrders } = readLedger();
  const order = currentOrders.find(row => row.orderNumber === number && row.supplierId === supplier.id);
  if (!order) throw new Error("Order unavailable. Return to Orders and try again.");
  const parsed = statusUpdateSchema.safeParse(input);
  if (!parsed.success || !nextStatuses(orderStatusSchema.parse(order.status)).includes(parsed.data.status)) {
    throw new Error("This action is unavailable. Refresh to check the latest order status.");
  }
  local.updates.push({
    id: crypto.randomUUID(), orderId: order.id, status: parsed.data.status,
    createdAt: new Date().toISOString(), actorRole: "SUPPLIER",
  });
  save(local);
}
