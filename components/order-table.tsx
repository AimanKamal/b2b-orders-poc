import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { OrderPage, OrderRow } from "@/contracts/order-list";
import { orderDate } from "@/lib/order-list";
import { OrderStatusBadge } from "./order-status-badge";
import { Button, buttonVariants } from "./ui/button";

import { money } from "@/lib/order-format";

type Props = {
  result: OrderPage;
  columns: { customerName: boolean };
  actionLabel: string;
  detailsHref: (row: OrderRow) => string;
  onNavigate: () => void;
  onPageChange: (page: number) => void;
};

export function OrderTable({ result, columns, actionLabel, detailsHref, onNavigate, onPageChange }: Props) {
  const { rows, page, totalPages, total } = result;
  return (
    <div className="space-y-3 text-sm">
      <p role="status">
        {total} matching {total === 1 ? "order" : "orders"}
        {totalPages > 0 && ` · Page ${page} of ${totalPages}`}
      </p>
      {rows.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border bg-card">
          <table aria-label="Orders" className="w-full text-left whitespace-nowrap [&_td]:p-3 [&_th]:p-3">
            <thead className="bg-secondary">
              <tr>
                <th>Order ID</th>
                {columns.customerName && <th>Customer name</th>}
                <th>Order date</th>
                <th className="text-right">Total quantity</th>
                <th className="text-right">Total amount</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((row) => (
                <tr key={row.id} className="border-t hover:bg-muted">
                  <th scope="row">{row.orderNumber}</th>
                  {columns.customerName && <td>{row.customerName}</td>}
                  <td><time dateTime={row.createdAt}>{orderDate(row.createdAt)}</time></td>
                  <td className="text-right">{row.totalQuantity}</td>
                  <td className="text-right">{money(row.totalAmount)}</td>
                  <td><OrderStatusBadge status={row.status} /></td>
                  <td>
                    <Link onNavigate={onNavigate} className={buttonVariants({ variant: "outline", size: "sm" })} href={detailsHref(row)}>
                      {actionLabel}<span className="sr-only"> for {row.orderNumber}</span><ArrowRight aria-hidden />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {totalPages > 1 && (
        <nav aria-label="Order pages" className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => onPageChange(page - 1)}>Previous</Button>
          <select aria-label="Go to page" className="h-9 rounded-lg border bg-card px-2"
            value={page} onChange={(event) => onPageChange(Number(event.target.value))}>
            {Array.from({ length: totalPages }, (_, index) => (
              <option key={index} value={index + 1}>Page {index + 1}</option>
            ))}
          </select>
          <Button variant="outline" disabled={page === totalPages} onClick={() => onPageChange(page + 1)}>Next</Button>
        </nav>
      )}
    </div>
  );
}
