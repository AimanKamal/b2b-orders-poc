import "server-only";
import type { Identity } from "@/contracts/auth";
import { authError, noStore, requireAuthentication, requireRole, requireSameOrigin } from "./auth/authorization";
import { AmountOverflow } from "./services/orders";

export function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: noStore });
}

export function invalid() {
  return json({ error: "Invalid request" }, 400);
}

export function missing() {
  return json({ error: "Not found" }, 404);
}

export async function authorized(
  request: Request,
  access: "customer" | "supplier" | "both",
  handle: (identity: Identity) => Promise<Response>,
) {
  try {
    if (request.method === "POST" || request.method === "PATCH") {
      const denied = requireSameOrigin(request);
      if (denied) return denied;
    }
    const identity = await requireAuthentication(request);
    if (identity instanceof Response) return identity;
    if (access !== "both") {
      const result = requireRole(identity, access === "customer" ? "CUSTOMER" : "SUPPLIER");
      if (result instanceof Response) return result;
    }
    return await handle(identity);
  } catch (error) {
    return error instanceof AmountOverflow ? invalid() : authError(500);
  }
}
