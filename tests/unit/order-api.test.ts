import { expect, test } from "vitest";
import { purchaseOrderSchema } from "@/contracts/order-creation";
import { businessRange, calculateTotals, formatOrderNumber } from "@/server/services/orders";

test("ORD-BU01 creation validation", () => {
  const item = { productId: crypto.randomUUID(), quantity: 3 };
  const input = { shippingAddressId: crypto.randomUUID(), items: [item] };
  const accepts = (value: unknown) => purchaseOrderSchema.safeParse(value).success;
  expect(accepts(input)).toBe(true);
  expect(accepts({ ...input, items: [{ ...item, quantity: 2147483647 }] })).toBe(true);
  for (const patch of [
    { shippingAddressId: "invalid" }, { items: [] }, { items: [item, item] },
    { customerId: crypto.randomUUID() }, { totalAmount: "0.01" },
    { items: [{ ...item, productId: "bad" }] }, { items: [{ ...item, unitPrice: "0.01" }] },
    ...[0, -1, 1.5, 2147483648].map(quantity => ({ items: [{ ...item, quantity }] })),
  ]) expect.soft(accepts({ ...input, ...patch }), JSON.stringify(patch)).toBe(false);
});

test("ORD-BU02 exact monetary arithmetic", () => {
  expect(calculateTotals([
    { unitPrice: "0.10", quantity: 3 }, { unitPrice: "0.20", quantity: 1 },
    { unitPrice: "9007199254740992.01", quantity: 2 },
  ])).toEqual({ lineTotals: ["0.30", "0.20", "18014398509481984.02"], totalAmount: "18014398509481984.52" });
  expect(() => calculateTotals([{ unitPrice: "9999999999999999999999.99", quantity: 2 }])).toThrow();
});

test("ORD-BU03 Malaysian date boundaries", () => {
  expect(businessRange("2026-12-14", "2026-12-14")).toEqual({
    gte: new Date("2026-12-13T16:00:00Z"), lt: new Date("2026-12-14T16:00:00Z"),
  });
  expect(businessRange("2026-12-31", "2027-01-02")).toEqual({
    gte: new Date("2026-12-30T16:00:00Z"), lt: new Date("2027-01-02T16:00:00Z"),
  });
});

test("ORD-BU04 public number at Malaysian new year", () => {
  expect(formatOrderNumber(BigInt(46), new Date("2026-12-31T15:59:59Z"))).toBe("PO-2026-0046");
  expect(formatOrderNumber(BigInt(12345), new Date("2026-12-31T16:00:00Z"))).toBe("PO-2027-12345");
});
