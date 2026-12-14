import { expect, test, vi } from "vitest";
import { claims, fixture, tamper } from "../auth-fixtures";
import { verifySession } from "@/server/auth/session";
import { requireRole } from "@/server/auth/authorization";
import customers from "@/data/customers.json";
import supplier from "@/data/supplier.json";

const identities = [customers[0], supplier].map(({ accountId, id, name }, index) => ({
  accountId,
  companyId: id,
  companyName: name,
  role: index === 0 ? "CUSTOMER" as const : "SUPPLIER" as const,
}));

test("AUTH-U01 valid signed session", () => {
  expect(verifySession(fixture())).toStrictEqual(claims);
});

test("AUTH-U02 tampered or malformed session", () => {
  const token = fixture();
  const changed = fixture({ ...claims, accountId: "harbor" }).split(".")[0];
  for (const invalid of [
    tamper(token), token.replace(/^[^.]+/, changed), "", "broken",
    token + ".extra", token.split(".")[0] + ".x", "%.$",
  ]) {
    expect(verifySession(invalid)).toBeNull();
  }
});

test("AUTH-U03 expired session", () => {
  const token = fixture();
  for (const seconds of [claims.exp, claims.exp + 1]) {
    vi.setSystemTime(seconds * 1000);
    expect(verifySession(token)).toBeNull();
  }
});

test("AUTH-U04 authorized role", () => {
  for (const identity of identities) {
    expect(requireRole(identity, identity.role)).toStrictEqual(identity);
  }
});

test("AUTH-U05 unauthorized role", () => {
  for (const identity of identities) {
    const required = identity.role === "CUSTOMER" ? "SUPPLIER" : "CUSTOMER";
    const denied = requireRole(identity, required);
    expect(denied).toBeInstanceOf(Response);
    expect(denied).toMatchObject({ status: 403 });
  }
});
