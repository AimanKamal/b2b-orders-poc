import { pdf } from "@react-pdf/renderer";
import supplier from "@/data/supplier.json";
import { readAccount } from "@/lib/mock-session";
import { orderDetails } from "@/lib/mock-orders";
import { invoiceEligible } from "@/lib/order-lifecycle";
import { invoiceMetadata } from "@/lib/invoice-metadata";
import { invoiceDocument } from "./invoice-document";

export async function downloadInvoice(number: string) {
  const account = readAccount();
  const order = orderDetails(account, number);
  if (account?.role !== "CUSTOMER" || !order || order.unavailable ||
      order.supplierId !== supplier.id || !invoiceEligible(order.status)) {
    throw new Error("Invoice unavailable. Refresh and check your order status.");
  }
  const metadata = invoiceMetadata(order.orderNumber, order.history);
  const blob = await pdf(invoiceDocument({ order, ...metadata })).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = metadata.invoiceNumber + ".pdf";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
