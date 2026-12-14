import type { OrderStatus } from "@/contracts/domain";
import { orderDate } from "./order-list";

export function invoiceMetadata(
  orderNumber: string,
  history: readonly { status: OrderStatus; createdAt: string }[],
) {
  // Both order detail readers supply chronological history.
  const accepted = history.find(event => event.status === "ACCEPTED");
  if (!accepted) throw new Error("Cannot issue invoice. The acceptance date is missing from order history.");
  if (!/^PO-\d{4}-\d+$/.test(orderNumber)) throw new Error("Invalid invoice source number");
  return { invoiceNumber: orderNumber.replace(/^PO-/, "INV-"), issueDate: orderDate(accepted.createdAt) };
}
