import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import { invoiceDocument } from "@/components/invoice-document";
import type { Identity } from "@/contracts/auth";
import { invoiceMetadata } from "@/lib/invoice-metadata";
import { invoiceEligible } from "@/lib/order-lifecycle";

export { invoiceMetadata };
export const invoiceRenderer = { renderToBuffer };

export async function generateOrderInvoice(
  customer: Identity & { role: "CUSTOMER" },
  orderId: string,
): Promise<{ filename: string; bytes: Uint8Array<ArrayBuffer> } | "missing" | "conflict"> {
  const { getOrder } = await import("./order-store");
  const order = await getOrder(customer, orderId);
  if (!order) return "missing";
  if (!invoiceEligible(order.status)) return "conflict";

  const metadata = invoiceMetadata(order.orderNumber, order.history);
  const { db } = await import("@/server/db/client");
  const supplier = await db.supplier.findUniqueOrThrow({
    where: { id: order.supplierId }, select: { name: true },
  });
  const document = invoiceDocument({ order, supplierName: supplier.name, ...metadata });
  const buffer = await invoiceRenderer.renderToBuffer(document);
  return { filename: metadata.invoiceNumber + ".pdf", bytes: new Uint8Array(buffer) };
}
