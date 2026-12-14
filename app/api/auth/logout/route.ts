import { authError, noStore, requireSameOrigin, sessionCookie } from "@/server/auth/authorization";

export async function POST(request: Request): Promise<Response> {
  try {
    const denied = requireSameOrigin(request);
    if (denied) return denied;
    return new Response(null, {
      status: 204,
      headers: { ...noStore, "Set-Cookie": sessionCookie(request, null) },
    });
  } catch {
    return authError(500);
  }
}
