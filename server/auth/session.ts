import { createHmac, timingSafeEqual } from "node:crypto";
import { sessionClaimsSchema, type SessionClaims } from "@/contracts/auth";

export const sessionLifetime = 8 * 60 * 60;

function signature(payload: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error("Invalid session configuration");
  }
  return createHmac("sha256", secret).update(payload).digest();
}

export function signSession(accountId: string): string {
  const iat = Math.floor(Date.now() / 1000);
  const claims = sessionClaimsSchema.parse({ accountId, iat, exp: iat + sessionLifetime });
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return payload + "." + signature(payload).toString("base64url");
}

export function verifySession(token: string): SessionClaims | null {
  if (token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, mac] = parts;
  const supplied = Buffer.from(mac, "base64url");
  if (!payload || supplied.toString("base64url") !== mac) return null;
  const expected = signature(payload);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  const bytes = Buffer.from(payload, "base64url");
  if (bytes.toString("base64url") !== payload) return null;
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  const result = sessionClaimsSchema.safeParse(data);
  if (!result.success) return null;
  const { iat, exp } = result.data;
  const now = Math.floor(Date.now() / 1000);
  if (iat > now || exp <= now || exp - iat !== sessionLifetime) return null;
  return result.data;
}
