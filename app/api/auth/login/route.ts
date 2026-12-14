import { loginSchema } from "@/contracts/auth";
import { resolveAccount } from "@/server/auth/accounts";
import { authError, noStore, requireSameOrigin, sessionCookie } from "@/server/auth/authorization";
import { signSession } from "@/server/auth/session";

export async function POST(request: Request): Promise<Response> {
  try {
    const denied = requireSameOrigin(request);
    if (denied) return denied;
    const input = loginSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return authError(400);

    const identity = await resolveAccount(input.data.accountId);
    if (!identity) return authError(400);
    const token = signSession(identity.accountId);
    return Response.json(identity, {
      headers: { ...noStore, "Set-Cookie": sessionCookie(request, token) },
    });
  } catch {
    return authError(500);
  }
}
