import { authError, noStore, requireAuthentication } from "@/server/auth/authorization";

export async function GET(request: Request): Promise<Response> {
  try {
    const identity = await requireAuthentication(request);
    if (identity instanceof Response) return identity;
    return Response.json(identity, { headers: noStore });
  } catch {
    return authError(500);
  }
}
