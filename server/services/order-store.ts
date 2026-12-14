import "server-only";
import type { Identity } from "@/contracts/auth";
import type { PurchaseOrderInput } from "@/contracts/order-creation";
import type { OrderPage, OrderQuery } from "@/contracts/order-list";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db/client";
import { businessRange, calculateTotals, formatOrderNumber } from "./orders";

function scope(identity: Identity) {
  return identity.role === "CUSTOMER"
    ? { customerId: identity.companyId }
    : { supplierId: identity.companyId };
}

const relations = {
  items: { orderBy: { id: "asc" } },
  history: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.OrderInclude;

function serialize(order: Prisma.OrderGetPayload<{ include: typeof relations }>) {
  return {
    ...order, createdAt: order.createdAt.toISOString(), totalAmount: order.totalAmount.toFixed(2),
    items: order.items.map(item => ({
      ...item, unitPriceSnapshot: item.unitPriceSnapshot.toFixed(2), lineTotal: item.lineTotal.toFixed(2),
    })),
    history: order.history.map(event => ({ ...event, createdAt: event.createdAt.toISOString() })),
  };
}

export async function getOrder(identity: Identity, id: string, client: Prisma.TransactionClient = db) {
  const key = id.startsWith("PO-") ? { orderNumber: id } : { id };
  const order = await client.order.findFirst({ where: { ...key, ...scope(identity) }, include: relations });
  return order && serialize(order);
}

export async function createOrder(customerId: string, input: PurchaseOrderInput) {
  return db.$transaction(async tx => {
    const address = await tx.shippingAddress.findFirst({
      where: { id: input.shippingAddressId, customerId },
      include: { customer: { select: { name: true } } },
    });
    if (!address) return "missing-address" as const;

    const products = await tx.product.findMany({
      where: { id: { in: input.items.map(item => item.productId) } },
    });
    if (products.length !== input.items.length) return "missing-product" as const;
    const suppliers = await tx.supplier.findMany({ take: 2, select: { id: true } });
    if (suppliers.length !== 1) throw new Error("Expected one supplier");

    const catalog = new Map(products.map(product => [product.id, product]));
    const lines = input.items.map(({ productId, quantity }) => {
      const product = catalog.get(productId)!;
      return { productId, quantity, name: product.name, unitPrice: product.unitPrice.toFixed(2) };
    });
    const { lineTotals, totalAmount } = calculateTotals(lines);
    const [{ suffix }] = await tx.$queryRaw<{ suffix: bigint }[]>`
      SELECT nextval('order_number_seq') AS suffix
    `;
    const createdAt = new Date();
    const status = "PENDING_SUPPLIER_APPROVAL";
    const order = await tx.order.create({
      data: {
        customerId, supplierId: suppliers[0].id, customerNameSnapshot: address.customer.name,
        shippingAddressId: address.id, shippingAddressSnapshot: address.address,
        orderNumber: formatOrderNumber(suffix, createdAt), createdAt, status, totalAmount,
      },
    });
    const items = await tx.orderItem.createManyAndReturn({
      data: lines.map((line, index) => ({
        orderId: order.id, productId: line.productId, quantity: line.quantity,
        productNameSnapshot: line.name, unitPriceSnapshot: line.unitPrice, lineTotal: lineTotals[index],
      })),
    });
    const initial = await tx.orderStatusHistory.create({
      data: { orderId: order.id, createdAt, status, actorRole: "CUSTOMER" },
    });
    // RETURNING has no guaranteed order. Match the detail query’s UUID ordering.
    items.sort((a, b) => a.id.localeCompare(b.id));
    return serialize({ ...order, items, history: [initial] });
  }, { isolationLevel: "RepeatableRead" });
}

const pageSize = 10;

export async function listOrders(identity: Identity, query: OrderQuery): Promise<OrderPage> {
  // Prisma contains uses PostgreSQL ILIKE. Escape the pattern metacharacters.
  const term = query.q.trim().replace(/[\\%_]/g, "\\$&");
  const match = { contains: term, mode: "insensitive" } as const;
  const where: Prisma.OrderWhereInput = {
    ...scope(identity), status: query.status, createdAt: businessRange(query.start, query.end),
    OR: term ? [
      { orderNumber: match },
      ...(identity.role === "SUPPLIER" ? [{ customerNameSnapshot: match }] : []),
    ] : undefined,
  };
  return db.$transaction(async tx => {
    const total = await tx.order.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = Math.min(query.page, totalPages || 1);
    const orders = await tx.order.findMany({
      where, skip: (page - 1) * pageSize, take: pageSize,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true, orderNumber: true, customerNameSnapshot: true, createdAt: true,
        status: true, totalAmount: true, items: { select: { quantity: true } },
      },
    });
    const rows = orders.map(order => ({
      id: order.id, orderNumber: order.orderNumber, customerName: order.customerNameSnapshot,
      createdAt: order.createdAt.toISOString(), status: order.status, totalAmount: order.totalAmount.toFixed(2),
      totalQuantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
    }));
    return { rows, total, page, totalPages };
  }, { isolationLevel: "RepeatableRead" });
}
