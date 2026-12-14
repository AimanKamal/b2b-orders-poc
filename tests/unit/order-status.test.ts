import { expect, test } from "vitest";
import { orderStatusSchema, statusUpdateSchema, type OrderStatus } from "@/contracts/domain";
import { nextStatuses } from "@/lib/order-lifecycle";

const allowed: [OrderStatus, OrderStatus][] = [
  ["PENDING_SUPPLIER_APPROVAL", "ACCEPTED"],
  ["PENDING_SUPPLIER_APPROVAL", "REJECTED"],
  ["ACCEPTED", "DISPATCHED"],
  ["DISPATCHED", "IN_TRANSIT"],
  ["IN_TRANSIT", "DELIVERED"],
];

test("STS-U01 allowed transitions", () => {
  for (const [from, to] of allowed) expect(nextStatuses(from)).toContain(to);
});

test("STS-U02 forbidden transitions", () => {
  let checked = 0;
  for (const from of orderStatusSchema.options) {
    for (const to of orderStatusSchema.options) {
      if (allowed.some(([a, b]) => a === from && b === to)) continue;
      expect(nextStatuses(from), from).not.toContain(to);
      checked++;
    }
  }
  expect(checked).toBe(31);
});

test("STS-U03 strict status payload independent of current state", () => {
  for (const status of orderStatusSchema.options) {
    expect(statusUpdateSchema.parse({ status })).toEqual({ status });
  }
  for (const body of [
    {}, { status: "UNKNOWN" }, { status: "ACCEPTED", extra: true },
    ...[null, false, 1, {}, ["ACCEPTED"]].map(status => ({ status })),
  ]) expect(statusUpdateSchema.safeParse(body).success).toBe(false);
});
