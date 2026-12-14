import { z } from "zod";
import { orderStatusSchema } from "@/contracts/domain";
import type { OrderQuery } from "@/contracts/order-list";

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
