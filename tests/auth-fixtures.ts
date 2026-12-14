import { createHmac, randomBytes } from "node:crypto";
import { afterEach, beforeEach, vi } from "vitest";

export const secret = randomBytes(32).toString("hex");
export const now = 1_797_217_200;
export const lifetime = 8 * 3600;
export const claims = { accountId: "fern", iat: now, exp: now + lifetime };

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", secret);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now * 1000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

export function signature(payload: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function fixture(values = claims) {
  const payload = Buffer.from(JSON.stringify(values)).toString("base64url");
  return payload + "." + signature(payload);
}

export function tamper(token: string) {
  return token.replace(/\.(.)/, (_, first) => first === "A" ? ".B" : ".A");
}
