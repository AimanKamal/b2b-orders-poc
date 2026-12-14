import type { OrderStatus } from "@/contracts/domain";

const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_SUPPLIER_APPROVAL: ["ACCEPTED", "REJECTED"],
  ACCEPTED: ["DISPATCHED"],
  DISPATCHED: ["IN_TRANSIT"],
  IN_TRANSIT: ["DELIVERED"],
  DELIVERED: [],
  REJECTED: [],
};

export function nextStatuses(current: OrderStatus) {
  return transitions[current];
}

export function invoiceEligible(status: OrderStatus) {
  return ["ACCEPTED", "DISPATCHED", "IN_TRANSIT", "DELIVERED"].includes(status);
}
