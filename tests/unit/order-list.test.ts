import { expect, test } from "vitest";
import { statusLabel } from "@/components/order-status-badge";
import type { OrderQuery, OrderRow } from "@/contracts/order-list";
import { accounts } from "@/lib/mock-accounts";
import { customerOrders, findOrder } from "@/lib/mock-orders";
import { listOrders, readQuery } from "@/lib/order-list";

const ordersFor = (id: string) => customerOrders(accounts.find(account => account.id === id));
const fern = ordersFor("fern");
const defaults: OrderQuery = { q: "", start: "", end: "", page: 1 };
const numbers = (rows: OrderRow[]) => rows.map(row => row.orderNumber);

test("ORD-U01 — partial, case-insensitive search", () => {
  const matches = listOrders(fern, { ...defaults, q: "po-2026-004" });
  expect(numbers(matches.rows)).toEqual([
    "PO-2026-0045", "PO-2026-0044", "PO-2026-0043", "PO-2026-0041", "PO-2026-0040",
  ]);
});

test("ORD-U02 — pending status filter and display label", () => {
  const status = "PENDING_SUPPLIER_APPROVAL";
  const matches = listOrders(fern, { ...defaults, status });
  expect(statusLabel(status)).toBe("PENDING");
  expect(matches.rows.map(row => row.status)).toEqual(Array(6).fill(status));
});

test("ORD-U03 — inclusive Malaysian dates across UTC midnight offsets", () => {
  const rows = [
    "2026-08-01T15:59:59.999Z",
    "2026-08-01T16:00:00.000Z",
    "2026-08-02T15:59:59.999Z",
    "2026-08-03T15:59:59.999Z",
    "2026-08-03T16:00:00.000Z",
  ].map((createdAt, i) => ({ ...fern[i], createdAt }));
  const start = "2026-08-02";
  expect(listOrders(rows, { ...defaults, start, end: "2026-08-03" }).rows)
    .toEqual([rows[3], rows[2], rows[1]]);
  expect(listOrders(rows, { ...defaults, start, end: start }).rows).toEqual([rows[2], rows[1]]);
});

test("ORD-U04 — search, status and date range apply together", () => {
  const result = listOrders(fern, {
    ...defaults, q: "003", status: "ACCEPTED", start: "2026-10-06", end: "2026-11-20",
  });
  expect(numbers(result.rows)).toEqual(["PO-2026-0033"]);
  expect(result.rows[0].status).toBe("ACCEPTED");
});

test("ORD-U05 — newest first with descending order number for ties", () => {
  const [first, second, newest] = fern;
  const tied = { ...second, createdAt: first.createdAt };
  expect(listOrders([first, newest, tied], defaults).rows).toEqual([newest, tied, first]);
});

test("ORD-U06 — ten per page with correct totals and disjoint pages", () => {
  const pages = [1, 2, 3, 4].map(page => listOrders(fern, { ...defaults, page }));
  for (const page of pages) expect(page).toMatchObject({ total: 38, totalPages: 4 });
  expect(pages.map(page => page.rows.length)).toEqual([10, 10, 10, 8]);
  expect(numbers(pages.flatMap(page => page.rows)).sort()).toEqual(numbers(fern).sort());
  expect(numbers(pages[3].rows)).toEqual([
    "PO-2026-0009", "PO-2026-0008", "PO-2026-0007", "PO-2026-0005",
    "PO-2026-0004", "PO-2026-0003", "PO-2026-0002", "PO-2026-0001",
  ]);
});

test("ORD-U07 — invalid query parameters normalize and excessive pages clamp", () => {
  const parse = (raw: string) => readQuery(new URLSearchParams(raw));
  expect(parse("status=bogus&start=2026-02-30&end=bad")).toEqual(defaults);
  expect(parse("start=2026-11-01&end=2026-10-31")).toEqual(defaults);
  for (const page of ["0", "-1", "1.5", "abc"]) expect(parse("page=" + page).page).toBe(1);
  expect(listOrders(fern, parse("page=99"))).toMatchObject({ page: 4, totalPages: 4 });
});

test("ORD-U08 — mock customer ownership scopes the full distribution", () => {
  const cove = ordersFor("cove");
  expect(fern.map(row => row.customerName)).toEqual(Array(38).fill("Fern & Finch Retail"));
  expect(cove.map(row => row.customerName)).toEqual(Array(7).fill("Copper Cove Grocers"));
  expect(new Set([...numbers(fern), ...numbers(cove)]).size).toBe(45);
  expect(ordersFor("larch")).toEqual([]);
});

test("ORD-U09 — lookup resolves only an existing owned order", () => {
  expect(findOrder(fern, "PO-2026-0001")).toMatchObject({ orderNumber: "PO-2026-0001" });
  expect(findOrder(fern, "PO-2026-9999")).toBeUndefined();
  expect(findOrder(ordersFor("cove"), "PO-2026-0006")).toBeDefined();
  expect(findOrder(fern, "PO-2026-0006")).toBeUndefined();
});
