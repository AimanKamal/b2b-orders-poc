import type { SessionClaims } from "@/contracts/auth";

export function verifySession(token: string): SessionClaims | null {
  void token;
  throw new Error("Session verification not implemented");
}
