import { setTimeout as delay } from "node:timers/promises";
import { execFileSync } from "node:child_process";
import { config } from "dotenv";
import { Client } from "pg";

const database = "b2b_orders_e2e_test";

function connection() {
  const value = process.env.E2E_DATABASE_URL ?? config({
    path: ".env.e2e.local", processEnv: {}, quiet: true,
  }).parsed?.E2E_DATABASE_URL;
  if (!value) throw new Error("E2E_DATABASE_URL is required");
  const url = new URL(value);
  if (url.protocol !== "postgresql:" || url.host !== "127.0.0.1:5432" ||
      url.pathname !== "/" + database || !url.username || url.search || url.hash ||
      value !== url.href || !value.endsWith(url.pathname)) {
    throw new Error("Unsafe Playwright database configuration");
  }
  for (const other of [process.env.DATABASE_URL, process.env.TEST_DATABASE_URL]) {
    if (other && decodeURIComponent(new URL(other).pathname) === url.pathname) {
      throw new Error("Playwright requires a distinct database");
    }
  }
  return value;
}

export const databaseURL = connection();
const env = { ...process.env, DATABASE_URL: databaseURL };

async function verifiedClient() {
  const client = new Client({ connectionString: databaseURL });
  try {
    await client.connect();
    const { rows } = await client.query("SELECT current_database() AS name");
    if (rows[0].name !== database) throw new Error("Unexpected Playwright database");
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

export async function migrate() {
  const client = await verifiedClient();
  await client.end();
  execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], { env, stdio: "inherit" });
}

export async function resetDatabase() {
  const client = await verifiedClient();
  try {
    // A request from the previous context may still be reading related tables.
    // Acquire every lock without waiting while holding a partial set.
    const tables = `"Customer", "Supplier", "Product", "ShippingAddress",
                    "Order", "OrderItem", "OrderStatusHistory", "FeatureFlag"`;
    const deadline = Date.now() + 5000;
    while (true) {
      await client.query("BEGIN");
      try {
        await client.query(`LOCK TABLE ${tables} IN ACCESS EXCLUSIVE MODE NOWAIT`);
        break;
      } catch (error) {
        await client.query("ROLLBACK");
        if ((error as { code?: string }).code !== "55P03" || Date.now() >= deadline) throw error;
        await delay(50);
      }
    }
    await client.query(`TRUNCATE ${tables}; ALTER SEQUENCE order_number_seq RESTART; COMMIT;`);
  } finally {
    await client.end();
  }
  execFileSync(process.execPath, ["prisma/seed.mjs"], { env, stdio: "inherit" });
}
