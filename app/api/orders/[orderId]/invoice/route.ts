import { json } from "@/server/order-http";

type InvoiceHandler = (request: Request, context: { params: Promise<{ orderId: string }> }) => Promise<Response>;

export const GET: InvoiceHandler = async () => json({ error: "Not implemented" }, 501);
