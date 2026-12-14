import { randomInt, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, expect, test, vi } from "vitest";
import { claims, fixture } from "../auth-fixtures";
import { db } from "../database";
import supplier from "@/data/supplier.json";
import type { OrderStatus } from "@/contracts/domain";

vi.mock("server-only", () => ({}));
const { GET } = await import("@/app/api/orders/[orderId]/invoice/route");
const { invoiceRenderer } = await import("@/server/services/order-invoice");
const standardFontDataUrl = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")) + "/standard_fonts/";
const eligible = ["ACCEPTED", "DISPATCHED", "IN_TRANSIT", "DELIVERED"] as const;
const pending = "PENDING_SUPPLIER_APPROVAL";
const fixtures: { id: string; customerId: string; products: string[] }[] = [];

afterEach(async () => {
  for (const { id, customerId, products } of fixtures.splice(0)) {
    await db.$transaction([
      db.orderStatusHistory.deleteMany({ where: { orderId: id } }),
      db.orderItem.deleteMany({ where: { orderId: id } }),
      db.order.delete({ where: { id } }),
      db.shippingAddress.deleteMany({ where: { customerId } }),
      db.customer.delete({ where: { id: customerId } }),
      db.product.deleteMany({ where: { id: { in: products } } }),
    ]);
  }
});

async function prepare(status: OrderStatus = "ACCEPTED") {
  const accountId = "invoice-" + randomUUID();
  const steps = status === pending ? [] : status === "REJECTED" ? [status] :
    eligible.slice(0, eligible.indexOf(status) + 1);
  const result = await db.$transaction(async tx => {
    const customer = await tx.customer.create({ data: { accountId, name: "Willow Retail" } });
    const address = await tx.shippingAddress.create({
      data: { customerId: customer.id, address: "17 Jalan Meranti, Penang", isPrimary: true },
    });
    const tea = await tx.product.create({ data: { name: "Jasmine Tea", unitPrice: "12.35" } });
    const rice = await tx.product.create({ data: { name: "Basmati Rice", unitPrice: "250.80" } });
    const order = await tx.order.create({ data: {
      orderNumber: "PO-2026-9" + randomInt(10000000, 100000000),
      customerId: customer.id, customerNameSnapshot: customer.name, supplierId: supplier.id,
      shippingAddressId: address.id, shippingAddressSnapshot: address.address,
      createdAt: new Date("2026-06-01T10:00:00Z"), status, totalAmount: "1040.25",
      items: { create: [
        { productId: tea.id, productNameSnapshot: tea.name, unitPriceSnapshot: tea.unitPrice, quantity: 3, lineTotal: "37.05" },
        { productId: rice.id, productNameSnapshot: rice.name, unitPriceSnapshot: rice.unitPrice, quantity: 4, lineTotal: "1003.20" },
      ] },
      history: { create: [
        { status: pending, actorRole: "CUSTOMER", createdAt: new Date("2026-06-01T10:00:00Z") },
        ...steps.map((step, i) => ({
          status: step, actorRole: "SUPPLIER" as const, createdAt: new Date(Date.UTC(2026, 5, 2 + i, 16, 15)),
        })),
      ] },
    } });
    return { ...order, accountId, products: [tea.id, rice.id], invoice: "INV-" + order.orderNumber.slice(3) };
  });
  fixtures.push(result);
  return result;
}

function download(orderId: string, accountId = claims.accountId) {
  const headers = new Headers();
  if (accountId) headers.set("Cookie", "b2b_session=" + fixture({ ...claims, accountId }));
  return GET(new Request("https://shop.example/api/orders/" + orderId + "/invoice", { headers }),
    { params: Promise.resolve({ orderId }) });
}

async function readPdf(response: Response) {
  const data = new Uint8Array(await response.arrayBuffer());
  const task = getDocument({ data, standardFontDataUrl, stopAtErrors: true });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBeGreaterThan(0);
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      pages.push(items.flatMap(item => "str" in item ? [item.str] : []).join(" "));
    }
    const text = pages.join(" ").replace(/\s+/g, " ").trim();
    expect(text).toMatch(/\S/);
    return text;
  } finally {
    await task.destroy();
  }
}

async function errorResponse(response: Response, status: number, message: string | RegExp) {
  expect.soft(response.status).toBe(status);
  if (response.status !== status) return;
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("content-disposition")).toBeNull();
  expect(response.headers.get("content-type")).toMatch(/^application\/json\b/);
  const body = await response.text();
  expect(JSON.parse(body)).toEqual({ error: typeof message === "string" ? message : expect.stringMatching(message) });
  return { body, headers: Object.fromEntries(response.headers) };
}

test("INV-I01 — readable PDF attachments for every eligible status", async () => {
  for (const status of eligible) {
    const order = await prepare(status);
    const response = await download(order.id, order.accountId);
    expect.soft(response.status, status).toBe(200);
    if (response.status !== 200) continue;
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${order.invoice}.pdf"`);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await readPdf(response);
  }
});

test("INV-I02 — historical snapshots and itemized MYR totals", async () => {
  const order = await prepare();
  await db.$transaction([
    db.customer.update({ where: { id: order.customerId }, data: { name: "Current Retail" } }),
    db.shippingAddress.update({ where: { id: order.shippingAddressId }, data: { address: "88 New Street" } }),
    db.product.updateMany({ where: { id: { in: order.products } }, data: { name: "Current Product", unitPrice: "99.99" } }),
  ]);
  const response = await download(order.id, order.accountId);
  expect(response.status).toBe(200);
  const text = await readPdf(response);
  expect(text).toContain(order.invoice);
  expect(text).toContain("Purchase order " + order.orderNumber);
  expect(text).toContain("Issued 2026-06-03 (MYT)");
  expect(text).toContain("Ship to Willow Retail 17 Jalan Meranti, Penang");
  expect(text).toContain("Product Unit price Quantity Line total");
  expect(text).toMatch(/Jasmine Tea MYR 12\.35 3 MYR 37\.05(?= |$)/);
  expect(text).toMatch(/Basmati Rice MYR 250\.80 4 MYR 1,003\.20(?= |$)/);
  expect(text).toMatch(/Grand total MYR 1,040\.25(?= |$)/);
  expect(text).not.toMatch(/Current Retail|88 New Street|Current Product|99\.99/);
});

test("INV-I03 — pending and rejected orders cannot be invoiced", async () => {
  for (const status of [pending, "REJECTED"] as const) {
    const order = await prepare(status);
    const response = await download(order.id, order.accountId);
    await errorResponse(response, 409, /unavailable|not eligible|ineligible|not available|cannot|not yet/i);
  }
});

test("INV-I04 — authentication and customer role required", async () => {
  const order = await prepare();
  const anonymous = await download(order.id, "");
  const supplierResponse = await download(order.id, supplier.accountId);
  await Promise.all([
    errorResponse(anonymous, 401, "Authentication required"),
    errorResponse(supplierResponse, 403, "Forbidden"),
  ]);
});

test("INV-I05 — foreign and unknown orders are indistinguishable", async () => {
  const foreign = await prepare();
  const responses = await Promise.all([download(randomUUID()), download(foreign.id)]);
  const [unknown, other] = await Promise.all(responses.map(r => errorResponse(r, 404, "Not found")));
  expect(other).toEqual(unknown);
});

test("INV-I06 — invalid UUID never reaches rendering", async () => {
  const render = vi.spyOn(invoiceRenderer, "renderToBuffer");
  try {
    const response = await download("not-a-uuid");
    expect(render).not.toHaveBeenCalled();
    await errorResponse(response, 400, "Invalid request");
  } finally {
    render.mockRestore();
  }
});

test("INV-I07 — renderer failure remains private", async () => {
  const order = await prepare();
  const detail = "private renderer diagnostic";
  const render = vi.spyOn(invoiceRenderer, "renderToBuffer").mockRejectedValueOnce(new Error(detail));
  try {
    const response = await download(order.id, order.accountId);
    const result = await errorResponse(response, 500, "Internal server error");
    if (response.status !== 500) return;
    expect(render).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain(detail);
  } finally {
    render.mockRestore();
  }
});
