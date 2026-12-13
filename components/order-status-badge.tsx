import type { OrderStatus } from "@/contracts/domain";

const colors: Record<OrderStatus, string> = {
  PENDING_SUPPLIER_APPROVAL: "bg-amber-100 text-amber-900",
  ACCEPTED: "bg-blue-100 text-blue-900",
  REJECTED: "bg-red-100 text-red-900",
  DISPATCHED: "bg-indigo-100 text-indigo-900",
  IN_TRANSIT: "bg-violet-100 text-violet-900",
  DELIVERED: "bg-emerald-100 text-emerald-900",
};

export function statusLabel(status: OrderStatus) {
  return status === "PENDING_SUPPLIER_APPROVAL" ? "PENDING" : status.replaceAll("_", " ");
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap ${colors[status]}`}>
      {statusLabel(status)}
    </span>
  );
}
