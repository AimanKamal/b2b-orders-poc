import { z } from "zod";
import { orderStatusSchema } from "@/contracts/domain";
import type { OrderPage, OrderQuery, OrderRow } from "@/contracts/order-list";

const localDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kuala_Lumpur",
  dateStyle: "short",
});

export function orderDate(timestamp: string) {
  return localDate.format(new Date(timestamp));
}

export function readQuery(params: Pick<URLSearchParams, "get">): OrderQuery {
  const page = params.get("page") ?? "";
  const date = z.iso.date().refine((value) => !value.startsWith("0000"));
  const start = date.safeParse(params.get("start")).data ?? "";
  const end = date.safeParse(params.get("end")).data ?? "";
  const reversed = start && end && start > end;
  return {
    q: params.get("q") ?? "",
    status: orderStatusSchema.safeParse(params.get("status")).data,
    start: reversed ? "" : start,
    end: reversed ? "" : end,
    page: /^[1-9]\d*$/.test(page) && Number.isSafeInteger(Number(page)) ? Number(page) : 1,
  };
}

const pageSize = 10;

export function listOrders(
  scopedRows: OrderRow[],
  query: OrderQuery,
  searchCustomerName = false,
): OrderPage {
  const { q, status, start, end } = query;
  const term = q.trim().toLowerCase();
  const matches = scopedRows.filter((row) => {
    const date = orderDate(row.createdAt);
    return (!status || row.status === status)
      && (!start || date >= start)
      && (!end || date <= end)
      && (row.orderNumber.toLowerCase().includes(term)
        || (searchCustomerName && row.customerName.toLowerCase().includes(term)));
  });
  matches.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    || b.orderNumber.localeCompare(a.orderNumber));

  const total = matches.length;
  const totalPages = Math.ceil(total / pageSize);
  const page = Math.min(query.page, totalPages || 1);
  return { rows: matches.slice((page - 1) * pageSize, page * pageSize), total, page, totalPages };
}
