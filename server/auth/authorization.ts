import type { Identity } from "@/contracts/auth";
import type { Role } from "@/contracts/domain";
import { sessionLifetime, verifySession } from "./session";

const cookieName = "b2b_session";
export const noStore = { "Cache-Control": "no-store" };

const messages = {
  400: "Invalid login request",
  401: "Authentication required",
  403: "Forbidden",
  500: "Internal server error",
};

export function authError(status: keyof typeof messages) {
  return Response.json({ error: messages[status] }, { status, headers: noStore });
}

export function requireRole(identity: Identity, role: Role): Identity | Response {
  return identity.role === role ? identity : authError(403);
}

export async function requireAuthentication(request: Request): Promise<Identity | Response> {
  const cookies = request.headers.get("cookie")?.split(";")
    .map(part => part.trim()).filter(part => part.startsWith(cookieName + "="));
  if (cookies?.length !== 1) return authError(401);
  const claims = verifySession(cookies[0].slice(cookieName.length + 1));
  if (!claims) return authError(401);

  // Only load Prisma after the session has passed verification.
  const { resolveAccount } = await import("./accounts");
  return (await resolveAccount(claims.accountId)) ?? authError(401);
}

function applicationOrigin(request: Request) {
  const configured = process.env.APP_ORIGIN;
  const url = new URL(configured || request.url);
  if (!["http:", "https:"].includes(url.protocol) ||
      (configured && configured !== url.origin)) {
    throw new Error("Invalid application origin");
  }
  return url.origin;
}

export function requireSameOrigin(request: Request): Response | null {
  return request.headers.get("origin") === applicationOrigin(request) ? null : authError(403);
}

export function sessionCookie(request: Request, token: string | null) {
  const secure = applicationOrigin(request).startsWith("https:") || request.url.startsWith("https:");
  const age = token === null ? 0 : sessionLifetime;
  return `${cookieName}=${token ?? ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`;
}
