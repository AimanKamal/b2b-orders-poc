import { expect, test } from "vitest";
import { statusLabel } from "@/components/order-status-badge";
import type { OrderQuery } from "@/contracts/order-list";
import { readQuery } from "@/lib/order-list";

test("ORD-U02 — pending status display label", () => {
  expect(statusLabel("PENDING_SUPPLIER_APPROVAL")).toBe("PENDING");
});

test("ORD-U07 — invalid query parameters normalize", () => {
  const defaults: OrderQuery = { q: "", start: "", end: "", page: 1 };
  const parse = (raw: string) => readQuery(new URLSearchParams(raw));
  expect(parse("status=bogus&start=2026-02-30&end=bad")).toEqual(defaults);
  expect(parse("start=2026-11-01&end=2026-10-31")).toEqual(defaults);
  for (const page of ["0", "-1", "1.5", "abc"]) expect(parse("page=" + page).page).toBe(1);
  expect(parse("page=99").page).toBe(99);
});
