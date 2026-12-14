import { config } from "dotenv";
import { afterAll, beforeAll, expect, vi } from "vitest";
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
export const { db } = await import("@/server/db/client");

afterAll(async () => {
  await db.$disconnect();
  delete cache.db;
  if (original === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = original;
});

beforeAll(async () => {
  const rows = await db.$queryRaw`SELECT current_database() AS name`;
  expect(rows).toEqual([{ name: "b2b_orders_auth_test" }]);
});
