import { config } from "dotenv";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { claims, fixture, lifetime, now, signature, tamper } from "../auth-fixtures";
import type { Identity } from "@/contracts/auth";

// Vitest runs outside Next's server component module resolution.
vi.mock("server-only", () => ({}));

const connection = process.env.TEST_DATABASE_URL ?? config({
  path: ".env.test.local", processEnv: {}, quiet: true,
}).parsed?.TEST_DATABASE_URL;
if (!connection) throw new Error("TEST_DATABASE_URL is required");
const url = new URL(connection);
if (
  url.protocol !== "postgresql:" || url.host !== "127.0.0.1:5432" ||
  url.pathname !== "/b2b_orders_auth_test" || url.search || url.hash ||
  !url.username || connection !== url.href ||
  (process.env.DATABASE_URL && decodeURIComponent(new URL(process.env.DATABASE_URL).pathname) === url.pathname)
) throw new Error("Unsafe auth test database configuration");

const cache = globalThis as typeof globalThis & { db?: unknown };
if (cache.db) throw new Error("Refusing a preloaded Prisma client");
const original = process.env.DATABASE_URL;
process.env.DATABASE_URL = connection;
vi.resetModules();
const { db } = await import("@/server/db/client");

afterAll(async () => {
  await db.$disconnect();
  delete cache.db;
  if (original === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = original;
});

let customer: Identity;
let supplier: Identity;
beforeAll(async () => {
  const rows = await db.$queryRaw`SELECT current_database() AS name`;
  expect(rows).toEqual([{ name: "b2b_orders_auth_test" }]);
  const fern = await db.customer.findUniqueOrThrow({ where: { accountId: "fern" } });
  const harbor = await db.supplier.findUniqueOrThrow({ where: { accountId: "harbor" } });
  customer = { accountId: fern.accountId, role: "CUSTOMER", companyId: fern.id, companyName: fern.name };
  supplier = { accountId: harbor.accountId, role: "SUPPLIER", companyId: harbor.id, companyName: harbor.name };
});

const origin = "https://shop.example";
const foreign = "https://foreign.example";
const cookieName = "b2b_session";

async function login(body: unknown, source = origin) {
  const { POST } = await import("@/app/api/auth/login/route");
  return POST(new Request(origin + "/api/auth/login", {
    method: "POST", headers: { Origin: source, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

async function session(cookie = "") {
  const { GET } = await import("@/app/api/auth/session/route");
  return GET(new Request(origin + "/api/auth/session", {
    headers: cookie ? { Cookie: cookie } : {},
  }));
}

async function logout(cookie = "", source = origin) {
  const { POST } = await import("@/app/api/auth/logout/route");
  return POST(new Request(origin + "/api/auth/logout", {
    method: "POST", headers: { Origin: source, ...(cookie && { Cookie: cookie }) },
  }));
}

function readCookie(response: Response) {
  const cookies = response.headers.getSetCookie().filter(c => c.startsWith(cookieName + "="));
  expect(cookies).toHaveLength(1);
  const [pair, ...attributes] = cookies[0].split(/;\s*/);
  const attrs = new Map(attributes.map(attribute => {
    const [key, value] = attribute.split("=");
    return [key.toLowerCase(), value ?? ""];
  }));
  expect(attrs.get("path")).toBe("/");

  return { pair, attrs };
}

async function authenticated(response: Response, expected: Identity) {
  expect(response.status).toBe(200);
  expect(await response.json()).toStrictEqual(expected);
  const { pair, attrs } = readCookie(response);
  expect(attrs.get("httponly")).toBe("");
  expect(attrs.get("secure")).toBe("");
  expect(attrs.get("samesite")?.toLowerCase()).toBe("lax");
  if (attrs.has("max-age")) expect(attrs.get("max-age")).toBe(String(lifetime));
  if (!attrs.has("max-age") || attrs.has("expires")) {
    expect(Date.parse(attrs.get("expires") ?? "")).toBe(claims.exp * 1000);
  }
  const token = decodeURIComponent(pair.slice(cookieName.length + 1));
  const [payload, mac, ...extra] = token.split(".");
  expect(extra).toEqual([]);
  expect(mac).toBe(signature(payload));
  expect(JSON.parse(Buffer.from(payload, "base64url").toString())).toStrictEqual({
    ...claims, accountId: expected.accountId,
  });
  return pair;
}

async function denied(response: Response, status: number) {
  expect(response.status).toBe(status);
  if (status !== 401) {
    expect(response.headers.getSetCookie().some(c => c.startsWith(cookieName + "="))).toBe(false);
  }
  expect(await response.text()).not.toMatch(/"(accountId|role|companyId|companyName)"\s*:/);
}

test("AUTH-I01 customer login", async () => {
  await authenticated(await login({ accountId: "fern" }), customer);
});

test("AUTH-I02 supplier login", async () => {
  await authenticated(await login({ accountId: "harbor" }), supplier);
});

test("AUTH-I03 invalid login", async () => {
  for (const body of [{ accountId: "unknown" }, {}, null, { accountId: 42 }, { accountId: "" }]) {
    await denied(await login(body), 400);
  }

  // Exercise an ambiguous account without editing either seeded identity.
  const { accountId } = await db.customer.findUniqueOrThrow({ where: { accountId: "cove" } });
  const duplicate = await db.supplier.create({ data: { accountId, name: supplier.companyName } });
  try {
    await denied(await login({ accountId }), 400);
  } finally {
    await db.supplier.delete({ where: { id: duplicate.id } });
  }
});

test("AUTH-I04 session retrieval", async () => {
  const cookie = await authenticated(await login({ accountId: "fern" }), customer);
  const response = await session(cookie);
  expect(response.status).toBe(200);
  expect(await response.json()).toStrictEqual(customer);
});

test("AUTH-I05 invalid session retrieval", async () => {
  const expired = fixture({ ...claims, iat: now - lifetime, exp: now });
  for (const token of ["", expired, tamper(fixture()), "malformed"]) {
    await denied(await session(token && cookieName + "=" + token), 401);
  }
});

test("AUTH-I06 idempotent logout", async () => {
  let cookie = cookieName + "=" + fixture();
  for (const attempt of [cookie, "", cookieName + "=invalid"]) {
    const response = await logout(attempt);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    const { attrs } = readCookie(response);
    const cleared = attrs.has("max-age")
      ? /^-?0+$|^-\d+$/.test(attrs.get("max-age") ?? "")
      : Date.parse(attrs.get("expires") ?? "") <= now * 1000;
    expect(cleared).toBe(true);
    if (cleared) cookie = "";
    await denied(await session(cookie), 401);
  }
});

test("AUTH-I07 client identity manipulation", async () => {
  const response = await login({ ...supplier, accountId: "fern" });
  if (response.status === 400) return denied(response, 400);
  const cookie = await authenticated(response, customer);
  const result = await session(cookie);
  expect(result.status).toBe(200);
  expect(await result.json()).toStrictEqual(customer);
});

test("AUTH-I08 cross-origin request protection", async () => {
  const [start, end] = await Promise.all([
    login({ accountId: "fern" }, foreign),
    logout(cookieName + "=" + fixture(), foreign),
  ]);
  await denied(start, 403);
  await denied(end, 403);
});
