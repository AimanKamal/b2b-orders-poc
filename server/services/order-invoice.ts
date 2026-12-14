import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import type { Identity } from "@/contracts/auth";
import type { OrderStatus } from "@/contracts/domain";

export const invoiceRenderer = { renderToBuffer };

type InvoiceMetadata = (
  orderNumber: string,
  history: readonly { status: OrderStatus; createdAt: string }[],
) => { invoiceNumber: string; issueDate: string };

export const invoiceMetadata: InvoiceMetadata = () => {
  throw new Error("Invoice metadata not implemented");
};

type GenerateOrderInvoice = (
  customer: Identity & { role: "CUSTOMER" },
  orderId: string,
) => Promise<{ filename: string; bytes: Uint8Array<ArrayBuffer> } | "missing" | "conflict">;

export const generateOrderInvoice: GenerateOrderInvoice = async () => {
  throw new Error("Invoice generation not implemented");
};
