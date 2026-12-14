import { expect, test, vi } from "vitest";
import { orderStatusSchema } from "@/contracts/domain";
import { invoiceEligible } from "@/lib/order-lifecycle";
import { invoiceMetadata } from "@/server/services/order-invoice";

vi.mock("server-only", () => ({}));

test("INV-U01 — invoice eligibility", () => {
  const expected = {
    PENDING_SUPPLIER_APPROVAL: false, REJECTED: false, ACCEPTED: true,
    DISPATCHED: true, IN_TRANSIT: true, DELIVERED: true,
  };
  for (const status of orderStatusSchema.options) {
    expect(invoiceEligible(status), status).toBe(expected[status]);
  }
});

test("INV-U02 — deterministic invoice metadata", () => {
  const original = [
    { status: "PENDING_SUPPLIER_APPROVAL", createdAt: "2026-01-01T12:00:00Z" },
    { status: "ACCEPTED", createdAt: "2026-01-02T16:05:00Z" },
  ] as const;
  const later = [
    ...original,
    { status: "DISPATCHED", createdAt: "2026-01-04T03:00:00Z" },
    { status: "IN_TRANSIT", createdAt: "2026-01-05T03:00:00Z" },
    { status: "DELIVERED", createdAt: "2026-01-06T03:00:00Z" },
  ] as const;
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    for (const suffix of ["0046", "123456"]) {
      const expected = { invoiceNumber: "INV-2026-" + suffix, issueDate: "2026-01-03" };
      for (const download of ["2026-02-01", "2027-03-01"]) {
        vi.setSystemTime(new Date(download));
        for (const history of [original, later]) {
          expect(invoiceMetadata("PO-2026-" + suffix, history)).toEqual(expected);
        }
      }
    }
  } finally {
    vi.useRealTimers();
  }
});
