import { json } from "@/server/order-http";

export async function PATCH(request: Request, context: { params: Promise<{ orderId: string }> }) {
  void request;
  void context;
  return json({ error: "Not implemented" }, 501);
}
