import { beforeAll, afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { claims, fixture } from "../auth-fixtures";
import { db } from "../database";
import products from "@/data/products.json";
import customers from "@/data/customers.json";
import supplier from "@/data/supplier.json";
import addresses from "@/data/shipping-addresses.json";
import type { OrderPage } from "@/contracts/order-list";

vi.mock("server-only", () => ({}));

const catalog = await import("@/app/api/products/route");
const shipping = await import("@/app/api/shipping-addresses/route");
const orders = await import("@/app/api/orders/route");
const detail = await import("@/app/api/orders/[orderId]/route");
const origin = "https://shop.example";
const customer = customers.find(c => c.accountId === "fern")!;
const address = addresses.find(a => a.customerId === customer.id)!;
const foreign = addresses.find(a => a.customerId !== customer.id)!;
const pending = "PENDING_SUPPLIER_APPROVAL";
const input = {
  shippingAddressId: address.id,
  items: [{ productId: products[0].id, quantity: 3 }, { productId: products[1].id, quantity: 2 }],
};

function request(path: string, accountId = "fern", body?: unknown, source = origin) {
  return new Request(origin + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: source, "Content-Type": "application/json",
      ...(accountId && { Cookie: "b2b_session=" + fixture({ ...claims, accountId }) }),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function create(body: unknown = input, user = "fern", source = origin) {
  return orders.POST(request("orders", user, body, source));
}

function read(orderId: string, user = "fern") {
  return detail.GET(request("orders/" + orderId, user), { params: Promise.resolve({ orderId }) });
}

async function json(response: Response, status = 200) {
  expect(response.status).toBe(status);
  return response.json();
}

function allOrders() {
  return db.order.findMany({
    include: { items: true, history: { orderBy: { createdAt: "asc" } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}
type RecordWithLines = Awaited<ReturnType<typeof allOrders>>[number];
let seed: RecordWithLines[];
let own: RecordWithLines[];
let assigned: RecordWithLines[];

beforeAll(async () => {
  seed = await allOrders();
  expect(seed).toHaveLength(45);
  own = seed.filter(o => o.customerId === customer.id);
  assigned = seed.filter(o => o.supplierId === supplier.id);
});

afterEach(async () => {
  if (!seed) return;
  const orderId = { notIn: seed.map(o => o.id) };
  await db.$transaction([
    db.orderStatusHistory.deleteMany({ where: { orderId } }),
    db.orderItem.deleteMany({ where: { orderId } }),
    db.order.deleteMany({ where: { id: orderId } }),
  ]);
});

async function counts() {
  return Promise.all([db.order.count(), db.orderItem.count(), db.orderStatusHistory.count()]);
}

function checkDetail(body: unknown, order: RecordWithLines) {
  expect(body).toMatchObject({
    id: order.id, orderNumber: order.orderNumber, status: order.status,
    customerNameSnapshot: order.customerNameSnapshot, shippingAddressSnapshot: order.shippingAddressSnapshot,
    createdAt: order.createdAt.toISOString(), totalAmount: order.totalAmount.toFixed(2),
    items: expect.arrayContaining(order.items.map(i => expect.objectContaining({
      productId: i.productId, productNameSnapshot: i.productNameSnapshot, quantity: i.quantity,
      unitPriceSnapshot: i.unitPriceSnapshot.toFixed(2), lineTotal: i.lineTotal.toFixed(2),
    }))),
    history: order.history.map(h => ({
      status: h.status, actorRole: h.actorRole, createdAt: h.createdAt.toISOString(),
    })),
  });
  expect(body).toHaveProperty("items.length", order.items.length);
}

async function created(response: Response) {
  const body = await json(response, 201);
  const id = z.uuid().parse(body.id);
  expect(seed.some(o => o.id === id)).toBe(false);
  const order = (await allOrders()).find(o => o.id === id)!;
  expect(order).toMatchObject({
    customerId: customer.id, supplierId: supplier.id, shippingAddressId: address.id,
    customerNameSnapshot: customer.name, shippingAddressSnapshot: address.address,
    status: pending, history: [{ status: pending, actorRole: "CUSTOMER", createdAt: order.createdAt }],
  });
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(order.createdAt);
  expect(order.orderNumber).toMatch(new RegExp("^PO-" + year + "-[0-9]{4,}$"));
  expect(order.totalAmount.toFixed(2)).toBe("103.30");
  expect(order.items).toHaveLength(2);
  input.items.forEach((item, index) => {
    const line = order.items.find(i => i.productId === item.productId)!;
    expect(line).toMatchObject({ ...item, productNameSnapshot: products[index].name });
    expect(line.unitPriceSnapshot.toFixed(2)).toBe(products[index].unitPrice);
    expect(line.lineTotal.toFixed(2)).toBe(["77.70", "25.60"][index]);
  });
  checkDetail(body, order);
  return order;
}

test("ORD-BI01 catalog and saved addresses", async () => {
  const [items, saved] = await Promise.all([
    catalog.GET(request("products")), shipping.GET(request("shipping-addresses")),
  ]);
  const expected = await db.product.findMany();
  expect(expected).toHaveLength(8);
  const actual = await json(items);
  expect(actual).toHaveLength(8);
  expect(actual).toEqual(expect.arrayContaining(expected.map(p => ({ ...p, unitPrice: p.unitPrice.toFixed(2) }))));
  const mine = await db.shippingAddress.findMany({ where: { customerId: customer.id } });
  const result = await json(saved);
  expect(result).toHaveLength(mine.length);
  expect(result).toEqual(expect.arrayContaining(mine));
  expect(result).not.toContainEqual(foreign);
});

test("ORD-BI02 persisted creation", async () => {
  const order = await created(await create());
  expect(await db.order.count()).toBe(seed.length + 1);
  const [state] = await db.$queryRaw<{ last_value: bigint }[]>`SELECT last_value FROM order_number_seq`;
  expect(BigInt(order.orderNumber.split("-")[2])).toBe(state.last_value);
});

test("ORD-BI03 invalid creation", async () => {
  const before = await counts();
  for (const body of [
    "{", { ...input, items: [] }, { ...input, customerId: foreign.customerId },
    { ...input, totalAmount: "1.00" }, { ...input, items: [{ ...input.items[0], unitPrice: "0.01" }] },
    { ...input, items: [{ productId: crypto.randomUUID(), quantity: 1 }] },
  ]) expect.soft((await create(body)).status).toBe(400);
  for (const shippingAddressId of [foreign.id, crypto.randomUUID()]) {
    expect.soft((await create({ ...input, shippingAddressId })).status).toBe(404);
  }
  expect(await counts()).toEqual(before);
});

test("ORD-BI04 authentication, role and origin", async () => {
  const before = await counts();
  for (const user of ["harbor", ""]) {
    const responses = [
      await create(input, user), await catalog.GET(request("products", user)),
      await shipping.GET(request("shipping-addresses", user)),
    ];
    if (!user) responses.push(await orders.GET(request("orders", user)), await read(own[0].id, user));
    for (const response of responses) expect.soft(response.status).toBe(user ? 403 : 401);
  }
  expect.soft((await create(input, "fern", "https://foreign.example")).status).toBe(403);
  expect(await counts()).toEqual(before);
});

test("ORD-BI05 concurrent creation", async () => {
  const responses = await Promise.all(Array.from({ length: 4 }, () => create()));
  const results = await Promise.all(responses.map(created));
  expect(new Set(results.map(o => o.id)).size).toBe(4);
  expect(new Set(results.map(o => o.orderNumber)).size).toBe(4);
  expect(await db.order.count()).toBe(seed.length + 4);
});

async function page(query: string, expected: RecordWithLines[], user = "harbor", number = 1) {
  const actual: OrderPage = await json(await orders.GET(request("orders?" + query, user)));
  expect(actual).toEqual({
    total: expected.length, totalPages: Math.ceil(expected.length / 10), page: number,
    rows: expected.slice((number - 1) * 10, number * 10).map(o => ({
      id: o.id, orderNumber: o.orderNumber, customerName: o.customerNameSnapshot,
      createdAt: o.createdAt.toISOString(), status: o.status, totalAmount: o.totalAmount.toFixed(2),
      totalQuantity: o.items.reduce((sum, i) => sum + i.quantity, 0),
    })),
  });
  return actual.rows.map(row => row.id);
}

test("ORD-BI06 customer listing", async () => {
  const first = await page("", own, "fern");
  const fernPages = [first];
  for (const n of [2, 3, 4]) fernPages.push(await page("page=" + n, own, "fern", n));
  expect(fernPages.map(rows => rows.length)).toEqual([10, 10, 10, 8]);
  const byId = new Map(seed.map(order => [order.id, order]));
  const fern = fernPages.flat().map(id => byId.get(id)!);
  expect(fern.map(order => order.orderNumber).sort()).toEqual(own.map(order => order.orderNumber).sort());
  expect(fern.slice(30).map(order => order.orderNumber)).toEqual([
    "PO-2026-0009", "PO-2026-0008", "PO-2026-0007", "PO-2026-0005",
    "PO-2026-0004", "PO-2026-0003", "PO-2026-0002", "PO-2026-0001",
  ]);
  const coveId = customers.find(c => c.accountId === "cove")!.id;
  const cove = await page("", seed.filter(o => o.customerId === coveId), "cove");
  expect(fern.map(o => o.customerNameSnapshot)).toEqual(Array(38).fill("Fern & Finch Retail"));
  expect(cove.map(id => byId.get(id)!.customerNameSnapshot)).toEqual(Array(7).fill("Copper Cove Grocers"));
  expect(new Set([...fernPages.flat(), ...cove].map(id => byId.get(id)!.orderNumber)).size).toBe(45);
  expect(await page("", [], "larch")).toEqual([]);

  const pendingOrders = await page("status=" + pending, own.filter(o => o.status === pending), "fern");
  expect(pendingOrders.map(id => byId.get(id)!.status)).toEqual(Array(6).fill(pending));
  const number = own[0].orderNumber;
  const prefix = number.slice(0, -1);
  await page("q=" + prefix.toLowerCase(), own.filter(o => o.orderNumber.startsWith(prefix)), "fern");
  await page("q=" + number, [own[0]], "fern");
  await page("q=" + seed.find(o => o.customerId !== customer.id)!.orderNumber, [], "fern");
  await page("q=Fern", [], "fern");
});

test("ORD-BI07 supplier search", async () => {
  await page("", assigned);
  await page("q=po-2026-001", assigned.filter(o => o.orderNumber.startsWith("PO-2026-001")));
  await page("q=iNcH", assigned.filter(o => o.customerNameSnapshot.includes("Finch")));
});

// Copy a complete seeded order so joins, quantities and history remain realistic.
async function copyOrder(source: RecordWithLines, suffix: number, date: string, historical = false) {
  const createdAt = new Date(date);
  return db.order.create({
    data: {
      orderNumber: "PO-2030-" + suffix, createdAt, status: source.status,
      customerId: source.customerId, supplierId: source.supplierId,
      shippingAddressId: source.shippingAddressId,
      shippingAddressSnapshot: historical ? "Former address" : source.shippingAddressSnapshot,
      customerNameSnapshot: historical ? "Former customer" : source.customerNameSnapshot,
      totalAmount: historical ? "2.46" : source.totalAmount,
      items: { create: historical ? [{
        productId: products[0].id, productNameSnapshot: "Former product",
        quantity: 2, unitPriceSnapshot: "1.23", lineTotal: "2.46",
      }] : source.items.map(i => ({
        productId: i.productId, productNameSnapshot: i.productNameSnapshot,
        quantity: i.quantity, unitPriceSnapshot: i.unitPriceSnapshot, lineTotal: i.lineTotal,
      })) },
      history: { create: source.history.map((h, index) => ({
        actorRole: h.actorRole, status: h.status, createdAt: new Date(createdAt.getTime() + index * 1000),
      })).reverse() },
    },
    include: { items: true, history: { orderBy: { createdAt: "asc" } } },
  });
}

test("ORD-BI08 combined filters and Malaysian midnight", async () => {
  await page("q=003&status=ACCEPTED&start=2026-10-06&end=2026-11-20",
    [own.find(o => o.orderNumber === "PO-2026-0033" && o.status === "ACCEPTED")!], "fern");
  const source = own.find(o => o.status === pending)!;
  await copyOrder(source, 9001, "2026-12-13T15:59:59.999Z");
  const first = await copyOrder(source, 9002, "2026-12-13T16:00:00Z");
  const last = await copyOrder(source, 9003, "2026-12-14T15:59:59.999Z");
  await copyOrder(source, 9004, "2026-12-14T16:00:00Z");
  await copyOrder(own.find(o => o.status === "ACCEPTED")!, 9005, "2026-12-14T01:00:00Z");
  await copyOrder(source, 8001, "2026-12-14T02:00:00Z");
  await page("q=2030-9&status=" + pending + "&start=2026-12-14&end=2026-12-14", [last, first]);
  for (const query of ["page=0", "page=1.5", "status=bad", "start=2026-02-30", "start=2026-12-15&end=2026-12-14"]) {
    expect((await orders.GET(request("orders?" + query))).status).toBe(400);
  }
});

test("ORD-BI09 stable pagination and clamping", async () => {
  await page("page=99", own, "fern", 4);
  const tied = assigned[8].createdAt.toISOString();
  await copyOrder(own[0], 9006, tied);
  await copyOrder(own[0], 9007, tied);
  const expected = (await allOrders()).filter(o => o.supplierId === supplier.id);
  const seen: string[] = [];
  for (let n = 1; n <= 5; n++) seen.push(...await page("page=" + n, expected, "harbor", n));
  expect(new Set(seen).size).toBe(47);
  await page("page=999", expected, "harbor", 5);
  await page("page=999&q=nonexistent", []);
});

test("ORD-BI10 historical details for both parties", async () => {
  const order = await copyOrder(own.find(o => o.status === "DELIVERED")!, 9008, "2030-01-01T00:00:00Z", true);
  for (const user of ["fern", "harbor"]) checkDetail(await json(await read(order.id, user)), order);
});

test("ORD-BI11 indistinguishable missing and foreign orders", async () => {
  const other = seed.find(o => o.customerId !== customer.id)!;
  const missing = await read(crypto.randomUUID());
  const denied = await read(other.id);
  const error = await json(missing, 404);
  expect(error).toEqual({ error: expect.any(String) });
  expect(await json(denied, 404)).toEqual(error);
  expect((await read("invalid")).status).toBe(400);
});

test("ORD-BI12 history failure rolls back preceding writes", async () => {
  const before = await counts();
  // nextval survives rollback and proves the exception came after the order insert.
  await db.$transaction([
    db.$executeRawUnsafe("CREATE SEQUENCE ord_bi12_marker"),
    db.$executeRawUnsafe(`CREATE FUNCTION ord_bi12_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.status = 'PENDING_SUPPLIER_APPROVAL' AND EXISTS (
          SELECT 1 FROM "Order" WHERE id = NEW."orderId"
            AND "shippingAddressId" = '${address.id}'::uuid
        ) THEN
          PERFORM nextval('ord_bi12_marker');
          RAISE EXCEPTION 'ord_bi12_private_failure';
        END IF;
        RETURN NEW;
      END $$`),
    db.$executeRawUnsafe('CREATE TRIGGER ord_bi12 BEFORE INSERT ON "OrderStatusHistory" FOR EACH ROW EXECUTE FUNCTION ord_bi12_fail()'),
  ]);
  try {
    const response = await create();
    expect.soft(response.status).toBe(500);
    expect.soft(await db.$queryRaw`SELECT is_called FROM ord_bi12_marker`).toEqual([{ is_called: true }]);
    expect(await counts()).toEqual(before);
    if (response.status === 500) expect(await response.json()).toEqual({ error: "Internal server error" });
  } finally {
    await db.$transaction([
      db.$executeRawUnsafe('DROP TRIGGER ord_bi12 ON "OrderStatusHistory"'),
      db.$executeRawUnsafe("DROP FUNCTION ord_bi12_fail()"),
      db.$executeRawUnsafe("DROP SEQUENCE ord_bi12_marker"),
    ]);
  }
});

test("ORD-BI13 exact public order-number retrieval for both parties", async () => {
  const first = own.find(order => order.orderNumber === "PO-2026-0001")!;
  const longer = await copyOrder(first, 12345, "2030-01-02T00:00:00Z");
  const shorter = await copyOrder(first, 1234, "2030-01-01T00:00:00Z");
  for (const order of [first, shorter, longer]) {
    for (const user of ["fern", "harbor"]) {
      checkDetail(await json(await read(order.orderNumber, user)), order);
    }
  }
  const cove = seed.find(order => order.orderNumber === "PO-2026-0006")!;
  checkDetail(await json(await read(cove.orderNumber, "cove")), cove);
});

test("ORD-BI14 public-number isolation and malformed identifiers", async () => {
  for (const invalid of ["PO-2026-045", "PO-26-0045", "PO-2026-004X", "PO-2026-0045-extra", "po-2026-0045"]) {
    expect((await read(invalid)).status).toBe(400);
  }
  const order = await copyOrder(own[0], 56789, "2030-01-01T00:00:00Z");
  const second = await db.supplier.create({ data: { accountId: crypto.randomUUID(), name: "Temporary supplier" } });
  try {
    await db.order.update({ where: { id: order.id }, data: { supplierId: second.id } });
    const missing = await json(await read("PO-2026-9999"), 404);
    expect(missing).toEqual({ error: "Not found" });
    expect(await json(await read("PO-2026-0006"), 404)).toEqual(missing);
    expect(await json(await read(order.orderNumber, "harbor"), 404)).toEqual(missing);
    expect(await json(await read("PO-2030-5678"), 404)).toEqual(missing);
  } finally {
    await db.order.update({ where: { id: order.id }, data: { supplierId: order.supplierId } });
    await db.supplier.delete({ where: { id: second.id } });
  }
});
