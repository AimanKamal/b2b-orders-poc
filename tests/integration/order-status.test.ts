import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fixture, lifetime } from "../auth-fixtures";
import { db } from "../database";
import type { OrderStatus } from "@/contracts/domain";
import supplier from "@/data/supplier.json";
import products from "@/data/products.json";
import addresses from "@/data/shipping-addresses.json";

vi.mock("server-only", () => ({}));
const { PATCH } = await import("@/app/api/orders/[orderId]/status/route");
const { GET } = await import("@/app/api/orders/[orderId]/route");
const { createOrder } = await import("@/server/services/order-store");
const origin = "https://shop.example";
const pending = "PENDING_SUPPLIER_APPROVAL";
const accept = { status: "ACCEPTED" };
const ids: string[] = [];
let second: string | undefined;

// Keep placement and audit times on the same clock as PostgreSQL.
beforeEach(() => vi.useRealTimers());

afterEach(async () => {
  const orderId = { in: ids };
  await db.$transaction([
    db.orderStatusHistory.deleteMany({ where: { orderId } }),
    db.orderItem.deleteMany({ where: { orderId } }),
    db.order.deleteMany({ where: { id: orderId } }),
    ...(second ? [db.supplier.delete({ where: { id: second } })] : []),
  ]);
  ids.length = 0;
  second = undefined;
});

function headers(accountId = supplier.accountId, source = origin) {
  const iat = Math.floor(Date.now() / 1000);
  return {
    Origin: source, "Content-Type": "application/json",
    ...(accountId && { Cookie: "b2b_session=" + fixture({ accountId, iat, exp: iat + lifetime }) }),
  };
}

function patch(orderId: string, body: unknown, user?: string, source?: string) {
  return PATCH(new Request(origin + "/api/orders/" + orderId + "/status", {
    method: "PATCH", headers: headers(user, source),
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ orderId }) });
}

function snapshot(id: string) {
  return db.order.findUniqueOrThrow({
    where: { id },
    include: { history: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, items: { orderBy: { id: "asc" } } },
  });
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;

async function prepare(...steps: OrderStatus[]) {
  const address = addresses[0];
  const order = await createOrder(address.customerId, {
    shippingAddressId: address.id, items: [{ productId: products[0].id, quantity: 1 }],
  });
  if (typeof order === "string") throw new Error(order);
  ids.push(order.id);
  if (steps.length) {
    await db.order.update({
      where: { id: order.id },
      data: {
        status: steps.at(-1),
        history: { create: steps.map((status, index) => ({
          status, actorRole: "SUPPLIER" as const, createdAt: new Date(Date.parse(order.createdAt) + index + 1),
        })) },
      },
    });
  }
  const row = await snapshot(order.id);
  expect(row.status).toBe(steps.at(-1) ?? pending);
  expect(row.history.map(h => h.status)).toEqual([pending, ...steps]);
  expect(row.history[0].actorRole).toBe("CUSTOMER");
  return row;
}

function check(response: Response, status: number) {
  expect.soft(response.status).toBe(status);
  expect.soft(response.headers.get("cache-control")).toContain("no-store");
}

async function success(before: Snapshot, status: OrderStatus, response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const orderId = before.id;
  const row = await snapshot(orderId);
  expect(row.status).toBe(status);
  expect(row.history).toHaveLength(before.history.length + 1);
  expect(row.history.slice(0, -1)).toEqual(before.history);
  const event = row.history.at(-1)!;
  expect(event).toMatchObject({ orderId, status, actorRole: "SUPPLIER" });
  expect(event.createdAt.getTime()).toBeGreaterThanOrEqual(before.history.at(-1)!.createdAt.getTime());
  const body = await response.json();
  expect(body.status).toBe(status);
  expect(body.history).toEqual(row.history.map(h => ({ ...h, createdAt: h.createdAt.toISOString() })));
  const detail = await GET(new Request(origin + "/api/orders/" + orderId, { headers: headers() }),
    { params: Promise.resolve({ orderId }) });
  expect(detail.status).toBe(200);
  expect(body).toEqual(await detail.json());
  return row;
}

async function unchanged(row: Snapshot, response: Response, status: number) {
  check(response, status);
  expect(await snapshot(row.id)).toEqual(row);
}

test("STS-I01 complete lifecycle", async () => {
  let row = await prepare();
  for (const status of ["ACCEPTED", "DISPATCHED", "IN_TRANSIT", "DELIVERED"] as const) {
    row = await success(row, status, await patch(row.id, { status }));
  }
});

test("STS-I02 rejection is terminal", async () => {
  const row = await prepare();
  const rejected = await success(row, "REJECTED", await patch(row.id, { status: "REJECTED" }));
  await unchanged(rejected, await patch(row.id, accept), 409);
});

test("STS-I03 invalid transitions", async () => {
  const cases: [OrderStatus[], OrderStatus][] = [
    [[], "DISPATCHED"], [["ACCEPTED", "DISPATCHED"], "ACCEPTED"],
    [["ACCEPTED"], "ACCEPTED"], [["REJECTED"], pending],
    [["ACCEPTED", "DISPATCHED", "IN_TRANSIT", "DELIVERED"], "IN_TRANSIT"],
  ];
  for (const [steps, status] of cases) {
    const row = await prepare(...steps);
    await unchanged(row, await patch(row.id, { status }), 409);
  }
});

test("STS-I04 authentication, role and origin", async () => {
  const row = await prepare();
  await unchanged(row, await patch(row.id, accept, ""), 401);
  await unchanged(row, await patch(row.id, accept, "fern"), 403);
  await unchanged(row, await patch(row.id, accept, supplier.accountId, "https://other.example"), 403);
});

test("STS-I05 supplier ownership", async () => {
  const { id } = await prepare();
  second = (await db.supplier.create({ data: { accountId: randomUUID(), name: "Temporary supplier" } })).id;
  await db.order.update({ where: { id }, data: { supplierId: second } });
  const row = await snapshot(id);
  const unknown = randomUUID();
  const missing = await patch(unknown, accept);
  await unchanged(row, missing, 404);
  expect(await db.order.findUnique({ where: { id: unknown } })).toBeNull();
  const foreign = await patch(id, accept);
  await unchanged(row, foreign, 404);
  expect([...foreign.headers]).toEqual([...missing.headers]);
  expect(await foreign.text()).toBe(await missing.text());
});

test("STS-I06 invalid requests", async () => {
  const row = await prepare();
  for (const body of ["{", {}, { status: "INVALID" }, { ...accept, extra: true }]) {
    await unchanged(row, await patch(row.id, body), 400);
  }
  await unchanged(row, await patch("invalid", accept), 400);
});

test("STS-I07 competing transitions", async () => {
  const row = await prepare();
  const lock = new Client({
    connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2000, statement_timeout: 2000,
  });
  const targets = ["ACCEPTED", "REJECTED"] as const;
  const requests: Promise<Response>[] = [];
  let finished = false;
  let overlap = false;
  try {
    await lock.connect();
    await lock.query("BEGIN");
    const held = await lock.query('SELECT pg_backend_pid() AS pid FROM "Order" WHERE id = $1 FOR UPDATE', [row.id]);
    expect(held.rowCount).toBe(1);
    for (const status of targets) {
      requests.push(patch(row.id, { status }).finally(() => { finished = true; }));
    }
    const deadline = performance.now() + 2500;
    // The second updater can queue behind the first instead of our connection.
    do {
      const result = await lock.query(`
        WITH RECURSIVE blocked(pid) AS (
          SELECT $1::int
          UNION
          SELECT a.pid FROM pg_stat_activity a JOIN blocked b
            ON b.pid = ANY(pg_blocking_pids(a.pid))
          WHERE a.datname = current_database() AND a.query ILIKE '%UPDATE%"Order"%'
        )
        SELECT count(*)::int AS waiting FROM blocked WHERE pid <> $1
      `, [held.rows[0].pid]);
      overlap = result.rows[0].waiting === 2;
      if (!overlap && !finished) await lock.query("SELECT pg_stat_clear_snapshot()");
    } while (!finished && !overlap && performance.now() < deadline);
  } finally {
    try {
      await lock.query("ROLLBACK");
    } finally {
      await lock.end();
      await Promise.allSettled(requests);
    }
  }
  const responses = await Promise.all(requests);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  expect(overlap, "both database updates queued before release").toBe(true);
  const winner = responses.findIndex(r => r.status === 200);
  check(responses[1 - winner], 409);
  await success(row, targets[winner], responses[winner]);
}, 15000);

test("STS-I08 audit failure rolls back status", async () => {
  const row = await prepare();
  // UUID returned by PostgreSQL. Restrict the trigger to this fixture.
  await db.$transaction([
    db.$executeRawUnsafe("CREATE SEQUENCE sts_i08_marker"),
    db.$executeRawUnsafe(`CREATE FUNCTION sts_i08_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW."orderId" = '${row.id}'::uuid AND NEW.status = 'ACCEPTED'
          AND EXISTS (SELECT 1 FROM "Order" WHERE id = NEW."orderId" AND status = NEW.status
                      AND xmin::text::bigint = txid_current() % 4294967296) THEN
          PERFORM nextval('sts_i08_marker');
          RAISE EXCEPTION 'Injected audit failure';
        END IF;
        RETURN NEW;
      END $$`),
    db.$executeRawUnsafe('CREATE TRIGGER sts_i08 BEFORE INSERT ON "OrderStatusHistory" FOR EACH ROW EXECUTE FUNCTION sts_i08_fail()'),
  ]);
  try {
    const response = await patch(row.id, accept);
    await unchanged(row, response, 500);
    expect.soft(await db.$queryRaw`SELECT is_called FROM sts_i08_marker`).toEqual([{ is_called: true }]);
    if (response.status === 500) expect(await response.json()).toEqual({ error: "Internal server error" });
  } finally {
    await db.$transaction([
      db.$executeRawUnsafe('DROP TRIGGER sts_i08 ON "OrderStatusHistory"'),
      db.$executeRawUnsafe("DROP FUNCTION sts_i08_fail()"),
      db.$executeRawUnsafe("DROP SEQUENCE sts_i08_marker"),
    ]);
  }
});
